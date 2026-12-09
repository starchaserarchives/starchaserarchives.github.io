
const BOOK_DATA_PATH = "../data/books.json";
const COMPLETED_KEY = "starchaser-completed-books";

// A reading edition is available when the publication is released
// and at least one chapter has been added to its data entry.

const bookId = document.body.dataset.bookId;
const pageRoot = document.getElementById("bookPageContent");

function getCompletedBooks() {
    try {
        const saved = JSON.parse(localStorage.getItem(COMPLETED_KEY));
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function getCoverMarkup(book) {
    if (book.cover && book.cover.trim() !== "") {
        return `
            <img
                src="../${escapeHTML(book.cover)}"
                alt="Cover of ${escapeHTML(book.title)}"
                onerror="this.style.display='none'; this.nextElementSibling.hidden=false;"
            >
            <div class="book-cover-placeholder" hidden>
                <span class="placeholder-mark">✳</span>
                <p>Cover artwork pending</p>
            </div>
        `;
    }

    return `
        <div class="book-cover-placeholder">
            <span class="placeholder-mark">✳</span>
            <p>Cover artwork pending</p>
        </div>
    `;
}

function renderUnavailablePage() {
    document.title = "Publication Unavailable | Starchaser Archives";

    pageRoot.innerHTML = `
        <section class="book-locked">
            <div class="book-locked-mark" aria-hidden="true">✳</div>
            <h1>Publication unavailable</h1>
            <p>This publication is not currently available.</p>
            <a class="button button-primary" href="index.html">
                Return to Catalogue
            </a>
        </section>
    `;
}

function renderLockedPage() {
    document.title = "Publication Access Restricted | Starchaser Archives";

    pageRoot.innerHTML = `
        <section class="book-locked">
            <div class="book-locked-mark" aria-hidden="true">✳</div>
            <h1>Publication access restricted</h1>
            <p>
                This publication will be revealed after the required
                reading collection has been completed.
            </p>
            <a class="button button-primary" href="index.html">
                Return to Catalogue
            </a>
        </section>
    `;
}

function renderBookPage(book, allBooks) {
    document.title = `${book.title} | Starchaser Archives`;

    const order = String(book.order).padStart(2, "0");
    const readerAvailable =
        book.status === "available" &&
        Array.isArray(book.chapters) &&
        book.chapters.length > 0;
    const completed = getCompletedBooks().includes(book.id);

    const readingAction = readerAvailable
        ? `
            <a class="button button-primary" href="../reader/index.html?book=${encodeURIComponent(book.id)}">
                ${completed ? "Read Again" : "Start Reading"}
            </a>
        `
        : `
            <span class="button button-primary" aria-disabled="true">
                Reading Edition Pending
            </span>
        `;

    const readingStatus = readerAvailable
        ? completed
            ? "You have completed this publication. You can revisit it at any time."
            : "Your reading progress will be saved automatically in this browser."
        : "The digital reading edition for this publication is still being prepared.";

    const suggestedCount = allBooks.filter(item => item.order < book.order).length;

    pageRoot.innerHTML = `
        <div class="book-breadcrumb">
            <a href="../index.html">Home</a>
            <span>/</span>
            <a href="index.html">Books</a>
            <span>/</span>
            <span>${escapeHTML(book.title)}</span>
        </div>

        <section class="book-overview">
            <div class="book-cover-frame">
                ${getCoverMarkup(book)}
            </div>

            <div class="book-information">
                <p class="book-category">${escapeHTML(book.category)}</p>

                <h1 class="book-title">${escapeHTML(book.title)}</h1>

                <div class="book-divider"></div>

                <p class="book-synopsis-label">About this publication</p>
                <p class="book-synopsis">${escapeHTML(book.synopsis || "Description to be announced.")}</p>

                ${book.releaseStatus === "work-in-progress" ? `
            <div class="book-page-notice">
            <strong>Work in Progress</strong>
            <p>
                This publication is being released in installments.
                New chapters will be added as the manuscript develops.
            </p>
            </div>
            ` : ""}
            
                <div class="book-details">
                    <div>
                        <p class="book-details-label">Collection</p>
                        <p class="book-detail-value">${escapeHTML(book.category)}</p>
                    </div>

                    <div>
                        <p class="book-details-label">Reading position</p>
                        <p class="book-detail-value">${book.order} of ${allBooks.length}</p>
                    </div>

                    <div>
                        <p class="book-details-label">Reading edition</p>
                        <p class="book-detail-value">${readerAvailable ? "Available" : "In preparation"}</p>
                    </div>
                </div>

                <div class="book-actions">
                    ${readingAction}
                    <a class="button button-secondary" href="index.html">
                        Back to Catalogue
                    </a>
                </div>

                <p class="book-reading-status">${readingStatus}</p>
            </div>
        </section>

        <div class="book-page-notice">
            Suggested reading order is provided to help readers follow
            the collection. The individual publications remain separate
            volumes and may explore different points in the wider archive.
        </div>

        <a class="book-back-link" href="index.html">
            ← Return to all publications
        </a>
    `;
}

async function initializeBookPage() {
    if (!pageRoot || !bookId) return;

    try {
        const response = await fetch(BOOK_DATA_PATH);

        if (!response.ok) {
            throw new Error("Unable to load publication data.");
        }

        const books = await response.json();
        const book = books.find(item => item.id === bookId);

        if (!book) {
            pageRoot.innerHTML = `
                <section class="book-locked">
                    <h1>Publication not found</h1>
                    <p>This publication could not be located in the catalogue.</p>
                    <a class="button button-primary" href="index.html">
                        Return to Catalogue
                    </a>
                </section>
            `;
            return;
        }

        if (book.status !== "available") {
            renderUnavailablePage();
            return;
        }

        if (book.lockedUntilAllComplete) {
            const completedBooks = getCompletedBooks();
            const otherBooks = books.filter(item => item.id !== book.id);
            const allOthersComplete = otherBooks.every(item =>
                completedBooks.includes(item.id)
            );

            if (!allOthersComplete) {
                renderLockedPage();
                return;
            }
        }

        renderBookPage(book, books);

    } catch (error) {
        console.error(error);

        pageRoot.innerHTML = `
            <section class="book-locked">
                <h1>Unable to load publication</h1>
                <p>Please refresh the page or return to the catalogue.</p>
                <a class="button button-primary" href="index.html">
                    Return to Catalogue
                </a>
            </section>
        `;
    }
}

initializeBookPage();
