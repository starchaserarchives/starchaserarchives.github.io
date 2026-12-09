/* =================================
   STARCHASER ARCHIVES
   BOOK CATALOGUE
================================= */

const BOOK_PROGRESS_KEY = "starchaser-reading-progress";
const BOOK_COMPLETION_KEY = "starchaser-completed-books";

let catalogueBooks = [];
let activeFilter = "all";

const collectionOrder = [
    "Primary Books",
    "Character Stories",
    "Corporate History"
];

function readLocalArray(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

function readLocalObject(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value && typeof value === "object" && !Array.isArray(value)
            ? value
            : {};
    } catch {
        return {};
    }
}

function getCompletedBookIds() {
    return readLocalArray(BOOK_COMPLETION_KEY);
}

function getBookProgress() {
    return readLocalObject(BOOK_PROGRESS_KEY);
}

function isBookAvailable(book) {
    return book.status === "available";
}

function isFinalBookUnlocked() {
    const completed = getCompletedBookIds();
    const firstEleven = catalogueBooks.filter(
        book => !book.lockedUntilAllComplete
    );

    return firstEleven.length > 0 &&
        firstEleven.every(book => completed.includes(book.id));
}

function formatDate(value, includeTime = false) {
    if (!value) return "Not yet updated";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not yet updated";

    const options = includeTime
        ? { dateStyle: "medium", timeStyle: "short" }
        : { year: "numeric", month: "short", day: "numeric" };

    return new Intl.DateTimeFormat(undefined, options).format(date);
}

function getChapterLabelForBook(book, chapterIndex) {
    const chapter = book.chapters?.[chapterIndex];
    if (!chapter) return "Not started";

    const type = (chapter.type || "chapter").toLowerCase();

    if (type === "prologue") return "Prologue";
    if (type === "epilogue") return "Epilogue";

    if (type === "chapter") {
        const number = book.chapters
            .slice(0, chapterIndex + 1)
            .filter(item => (item.type || "chapter").toLowerCase() === "chapter")
            .length;
        return `Chapter ${number}`;
    }

    return chapter.title || `Section ${chapterIndex + 1}`;
}

function getLatestChapterLabel(book) {
    const chapters = Array.isArray(book.chapters) ? book.chapters : [];
    if (chapters.length === 0) return "Not available";

    const epilogueIndex = chapters.findIndex(
        chapter => (chapter.type || "chapter").toLowerCase() === "epilogue"
    );
    if (epilogueIndex !== -1) return "Epilogue";

    const chapterIndexes = chapters
        .map((chapter, index) => ({
            chapter,
            index,
            type: (chapter.type || "chapter").toLowerCase()
        }))
        .filter(item => item.type === "chapter");

    if (chapterIndexes.length) {
        return getChapterLabelForBook(book, chapterIndexes.at(-1).index);
    }

    return getChapterLabelForBook(book, chapters.length - 1);
}

/* --------------------------------
   LOAD BOOK DATA
-------------------------------- */

async function loadCatalogue() {
    const response = await fetch("../data/books.json");

    if (!response.ok) {
        throw new Error("Unable to load books.json");
    }

    catalogueBooks = await response.json();

    renderStatistics();
    renderReadingOrder();
    renderCollections();
}

/* --------------------------------
   STATISTICS
-------------------------------- */

function renderStatistics() {
    const completed = getCompletedBookIds();
    const unlocked = isFinalBookUnlocked();

    const availableBooks = catalogueBooks.filter(book =>
        isBookAvailable(book) &&
        (!book.lockedUntilAllComplete || unlocked)
    );

    const completedCount = availableBooks.filter(
        book => completed.includes(book.id)
    ).length;

    document.getElementById("availableCount").textContent =
        availableBooks.length;

    document.getElementById("completedCount").textContent =
        completedCount;

    document.getElementById("remainingCount").textContent =
        availableBooks.length - completedCount;
}

/* --------------------------------
   SUGGESTED READING ORDER
   Unavailable entries keep their place,
   but their identifying information is blank.
-------------------------------- */

function renderReadingOrder() {
    const container = document.getElementById("readingOrderList");
    const completed = getCompletedBookIds();
    const unlocked = isFinalBookUnlocked();

    container.innerHTML = "";

    catalogueBooks
        .slice()
        .sort((a, b) => a.order - b.order)
        .forEach(book => {
            const available = isBookAvailable(book);
            const isLocked = book.lockedUntilAllComplete && !unlocked;
            const isVisible = available && !isLocked;
            const isCompleted = completed.includes(book.id);

            const entry = document.createElement(isVisible ? "a" : "div");
            entry.className = "order-entry";

            if (isVisible && isCompleted) entry.classList.add("completed");
            if (!isVisible) entry.classList.add("unavailable");

            if (isVisible) {
                entry.href = `../${book.page}`;
                entry.setAttribute("aria-label", `${book.title}, reading position ${book.order}`);
            } else {
                entry.setAttribute("aria-label", `Publication ${book.order} is not currently available`);
            }

            const number = document.createElement("span");
            number.className = "order-number";
            number.textContent = String(book.order).padStart(2, "0");

            const details = document.createElement("div");

            const title = document.createElement("h3");
            const description = document.createElement("p");

            if (isVisible) {
                title.textContent = book.title;
                description.textContent = book.category;
            } else {
                title.textContent = "";
                description.textContent = "";
                details.setAttribute("aria-hidden", "true");
            }

            details.append(title, description);

            const status = document.createElement("span");
            status.className = "order-status";
            status.textContent = isVisible
                ? (isCompleted ? "✓" : "→")
                : "";

            entry.append(number, details, status);
            container.appendChild(entry);
        });
}

/* --------------------------------
   BOOK CARDS
-------------------------------- */

function createBookCard(book, completed, progress) {
    const isCompleted = completed.includes(book.id);
    const saved = progress[book.id];

    const article = document.createElement("article");
    article.className = "catalogue-book";
    if (isCompleted) article.classList.add("completed");

    const link = document.createElement("a");
    link.className = "catalogue-book-link";
    link.href = `../${book.page}`;

    const cover = document.createElement("div");
    cover.className = "catalogue-cover";

    if (book.cover) {
        const image = document.createElement("img");
        image.src = `../${book.cover}`;
        image.alt = `${book.title} cover`;
        image.loading = "lazy";
        cover.appendChild(image);
    } else {
        const placeholder = document.createElement("span");
        placeholder.className = "catalogue-cover-placeholder";
        placeholder.textContent = "✦";
        cover.appendChild(placeholder);
    }

    if (isCompleted) cover.classList.add("completed-cover");
    link.appendChild(cover);

    const category = document.createElement("span");
    category.className = "book-category-label";
    category.textContent = book.category.toUpperCase();

    const title = document.createElement("h4");
    title.textContent = book.title;

    const description = document.createElement("p");
    description.textContent = book.synopsis || "";

    const metadata = document.createElement("dl");
    metadata.className = "book-update-meta";

    const lastChapter = saved
        ? (saved.chapterLabel || getChapterLabelForBook(book, saved.chapter))
        : "Not started";

    const metadataRows = [
        ["Last chapter read", lastChapter],
        ["Last read", saved?.lastRead ? formatDate(saved.lastRead, true) : "Not yet read"],
        ["Latest chapter", getLatestChapterLabel(book)],
        ["Last updated", formatDate(book.lastUpdated)]
    ];

    metadataRows.forEach(([label, value]) => {
        const row = document.createElement("div");
        const term = document.createElement("dt");
        const detail = document.createElement("dd");
        term.textContent = label;
        detail.textContent = value;
        row.append(term, detail);
        metadata.appendChild(row);
    });

    article.append(link, category, title, description, metadata);

    if (isCompleted) {
        const completion = document.createElement("span");
        completion.className = "book-completion-label";
        completion.textContent = "✓ Completed";
        article.appendChild(completion);
    }

    return article;
}

/* --------------------------------
   COLLECTION GROUPS AND FILTERS
-------------------------------- */

function renderCollections() {
    const container = document.getElementById("bookCollections");
    const completed = getCompletedBookIds();
    const progress = getBookProgress();
    const unlocked = isFinalBookUnlocked();

    container.innerHTML = "";

    collectionOrder.forEach(category => {
        const groupBooks = catalogueBooks.filter(book =>
            book.category === category &&
            isBookAvailable(book) &&
            (!book.lockedUntilAllComplete || unlocked)
        );

        const visibleBooks = groupBooks.filter(book => {
            const isCompleted = completed.includes(book.id);

            if (activeFilter === "read") return isCompleted;
            if (activeFilter === "unread") return !isCompleted;

            return true;
        });

        if (visibleBooks.length === 0) return;

        const group = document.createElement("section");
        group.className = "collection-group";

        const heading = document.createElement("div");
        heading.className = "collection-heading";

        const title = document.createElement("h3");
        title.textContent = category;

        const count = document.createElement("span");
        count.textContent = `${visibleBooks.length} PUBLICATION${visibleBooks.length === 1 ? "" : "S"}`;

        heading.append(title, count);

        const grid = document.createElement("div");
        grid.className = "book-grid";

        visibleBooks
            .sort((a, b) => a.order - b.order)
            .forEach(book => {
                grid.appendChild(createBookCard(book, completed, progress));
            });

        group.append(heading, grid);
        container.appendChild(group);
    });

    if (container.children.length === 0) {
        const empty = document.createElement("div");
        empty.className = "filter-empty";
        empty.textContent = activeFilter === "read"
            ? "You haven't completed any available publications yet."
            : activeFilter === "unread"
                ? "There are no unread available publications."
                : "No publications are currently available.";
        container.appendChild(empty);
    }
}

/* --------------------------------
   FILTER BUTTONS
-------------------------------- */

document.querySelectorAll(".filter-button").forEach(button => {
    button.addEventListener("click", () => {
        activeFilter = button.dataset.filter;

        document.querySelectorAll(".filter-button").forEach(item => {
            item.classList.toggle("active", item === button);
        });

        renderCollections();
    });
});

/* --------------------------------
   INITIALIZE
-------------------------------- */

document.addEventListener("DOMContentLoaded", async () => {
    try {
        await loadCatalogue();
    } catch (error) {
        console.error(error);
        document.getElementById("bookCollections").textContent =
            "The publication catalogue could not be loaded.";
    }
});
