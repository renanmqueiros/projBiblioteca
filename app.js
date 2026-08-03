import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  doc, 
  updateDoc, 
  deleteDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Configuração SDK Firebase v10+
const firebaseConfig = {
  apiKey: "SUA_API_KEY",
  authDomain: "SEU_PROJECT_ID.firebaseapp.com",
  projectId: "SEU_PROJECT_ID",
  storageBucket: "SEU_PROJECT_ID.appspot.com",
  messagingSenderId: "SEU_MESSAGING_SENDER_ID",
  appId: "SEU_APP_ID"
};

// Inicialização
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const booksCollection = collection(db, "books");

// Mapeamento de Elementos DOM
const bookForm = document.getElementById("book-form");
const bookIdInput = document.getElementById("book-id");
const titleInput = document.getElementById("title");
const authorInput = document.getElementById("author");
const yearInput = document.getElementById("year");
const statusInput = document.getElementById("status");
const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const booksList = document.getElementById("books-list");
const formTitle = document.getElementById("form-title");
const btnSave = document.getElementById("btn-save");
const btnCancel = document.getElementById("btn-cancel");

// Elementos de Métricas (Dashboard)
const statTotal = document.getElementById("stat-total");
const statAvailable = document.getElementById("stat-available");
const statBorrowed = document.getElementById("stat-borrowed");

// Estado Local
let localBooksCache = [];
let currentSort = { field: "title", direction: "asc" };

// Sanitização para proteção contra XSS
const sanitize = (str) => {
  const temp = document.createElement("div");
  temp.textContent = str;
  return temp.innerHTML;
};

// Atualiza o Painel de Indicadores
const updateMetrics = (books) => {
  const total = books.length;
  const available = books.filter(b => b.status === "Disponível").length;
  const borrowed = books.filter(b => b.status === "Emprestado").length;

  statTotal.textContent = total;
  statAvailable.textContent = available;
  statBorrowed.textContent = borrowed;
};

// Reseta o Formulário
const resetForm = () => {
  bookForm.reset();
  bookIdInput.value = "";
  formTitle.innerHTML = `<i class="fa-solid fa-plus-circle"></i> Cadastrar Novo Livro`;
  btnSave.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Salvar Livro`;
  btnCancel.classList.add("hidden");
};

// Atualiza visualmente os ícones dos cabeçalhos da tabela
const updateSortHeadersUI = () => {
  const fields = ["title", "author", "year"];
  fields.forEach(field => {
    const iconEl = document.getElementById(`icon-sort-${field}`);
    const thEl = iconEl?.closest("th");
    
    if (field === currentSort.field) {
      thEl?.classList.add("active-sort");
      iconEl.innerHTML = currentSort.direction === "asc" 
        ? `<i class="fa-solid fa-sort-up"></i>` 
        : `<i class="fa-solid fa-sort-down"></i>`;
    } else {
      thEl?.classList.remove("active-sort");
      iconEl.innerHTML = `<i class="fa-solid fa-sort"></i>`;
    }
  });

  sortSelect.value = `${currentSort.field}-${currentSort.direction}`;
};

// Aplica Ordenação, Filtro e Renderiza a Tabela
const processAndRenderBooks = () => {
  updateMetrics(localBooksCache);

  // 1. Filtragem local
  const searchTerm = searchInput.value.toLowerCase().trim();
  let result = localBooksCache.filter(book => 
    book.title.toLowerCase().includes(searchTerm) ||
    book.author.toLowerCase().includes(searchTerm)
  );

  // 2. Ordenação local por Título ou Ano
  result.sort((a, b) => {
    let valA = a[currentSort.field];
    let valB = b[currentSort.field];

    if (typeof valA === "string") {
      valA = valA.toLowerCase();
      valB = valB.toLowerCase();
    }

    if (valA < valB) return currentSort.direction === "asc" ? -1 : 1;
    if (valA > valB) return currentSort.direction === "asc" ? 1 : -1;
    return 0;
  });

  // 3. Renderização
  if (result.length === 0) {
    booksList.innerHTML = `<tr><td colspan="5" class="loading">Nenhum livro encontrado.</td></tr>`;
    return;
  }

  booksList.innerHTML = result.map(book => {
    const isAvailable = book.status === "Disponível";
    const badgeClass = isAvailable ? "badge-disponivel" : "badge-emprestado";
    const badgeIcon = isAvailable ? "fa-circle-check" : "fa-clock";

    return `
      <tr>
        <td><strong>${sanitize(book.title)}</strong></td>
        <td>${sanitize(book.author)}</td>
        <td>${sanitize(String(book.year))}</td>
        <td>
          <span class="badge ${badgeClass}">
            <i class="fa-solid ${badgeIcon}"></i> ${sanitize(book.status)}
          </span>
        </td>
        <td style="text-align: right;">
          <button class="btn btn-action btn-edit" onclick="handleEdit('${book.id}')">
            <i class="fa-solid fa-pen"></i> Editar
          </button>
          <button class="btn btn-action btn-delete" onclick="handleDelete('${book.id}')">
            <i class="fa-solid fa-trash"></i> Excluir
          </button>
        </td>
      </tr>
    `;
  }).join("");

  updateSortHeadersUI();
};

// Sincronização em Tempo Real (Firestore READ)
onSnapshot(booksCollection, (snapshot) => {
  localBooksCache = snapshot.docs.map(docSnapshot => ({
    id: docSnapshot.id,
    ...docSnapshot.data()
  }));

  processAndRenderBooks();
}, (error) => {
  console.error("Erro no Firestore:", error);
  booksList.innerHTML = `<tr><td colspan="5" class="loading">Erro ao carregar os dados.</td></tr>`;
});

// Operação CREATE & UPDATE
bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = bookIdInput.value;
  const bookData = {
    title: titleInput.value.trim(),
    author: authorInput.value.trim(),
    year: Number(yearInput.value),
    status: statusInput.value
  };

  try {
    if (id) {
      const bookRef = doc(db, "books", id);
      await updateDoc(bookRef, bookData);
    } else {
      await addDoc(booksCollection, bookData);
    }
    resetForm();
  } catch (error) {
    console.error("Erro ao salvar livro:", error);
    alert("Ocorreu um erro ao salvar o registro.");
  }
});

// Operação DELETE
window.handleDelete = async (id) => {
  if (confirm("Tem certeza que deseja remover este livro do acervo?")) {
    try {
      const bookRef = doc(db, "books", id);
      await deleteDoc(bookRef);
    } catch (error) {
      console.error("Erro ao remover:", error);
      alert("Erro ao excluir o registro.");
    }
  }
};

// Edição de Livro (Preenche o Formulário)
window.handleEdit = (id) => {
  const book = localBooksCache.find(item => item.id === id);
  if (!book) return;

  bookIdInput.value = book.id;
  titleInput.value = book.title;
  authorInput.value = book.author;
  yearInput.value = book.year;
  statusInput.value = book.status;

  formTitle.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Editar Livro`;
  btnSave.innerHTML = `<i class="fa-solid fa-check"></i> Atualizar Livro`;
  btnCancel.classList.remove("hidden");
  
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

btnCancel.addEventListener("click", resetForm);

// Eventos de Busca e Ordenação
searchInput.addEventListener("input", processAndRenderBooks);

sortSelect.addEventListener("change", (e) => {
  const [field, direction] = e.target.value.split("-");
  currentSort = { field, direction };
  processAndRenderBooks();
});

document.querySelectorAll("th.sortable").forEach(th => {
  th.addEventListener("click", () => {
    const field = th.dataset.sort;
    if (currentSort.field === field) {
      currentSort.direction = currentSort.direction === "asc" ? "desc" : "asc";
    } else {
      currentSort.field = field;
      currentSort.direction = "asc";
    }
    processAndRenderBooks();
  });
});