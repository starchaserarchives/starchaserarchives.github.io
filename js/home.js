const homeProgressKey = "starchaser-reading-progress";
const homeCompletedKey = "starchaser-completed-books";

async function getBookData() {
    const response = await fetch("data/books.json");
    if (!response.ok) throw new Error("Unable to load book catalogue.");
    return response.json();
}

function getHomeCompleted() {
    try {
        const value = JSON.parse(localStorage.getItem(homeCompletedKey));
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

function getHomeProgress() {
    try {
        const value = JSON.parse(localStorage.getItem(homeProgressKey));
        return value && typeof value === "object" ? value : {};
    } catch {
        return {};
    }
}

function homeChapterLabel(book, index) {
    const chapter = book.chapters?.[index];
    if (!chapter) return "Not started";

    const type = (chapter.type || "chapter").toLowerCase();
    if (type === "prologue") return "Prologue";
    if (type === "epilogue") return "Epilogue";

    if (type === "chapter") {
        const number = book.chapters
            .slice(0, index + 1)
            .filter(item => (item.type || "chapter").toLowerCase() === "chapter")
            .length;
        return `Chapter ${number}`;
    }

    return chapter.title || `Section ${index + 1}`;
}

function formatHomeDate(value, includeTime = false) {
    if (!value) return "Not yet read";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not yet read";

    return new Intl.DateTimeFormat(undefined, includeTime
        ? { dateStyle: "medium", timeStyle: "short" }
        : { dateStyle: "medium" }
    ).format(date);
}

function createFeaturedCard(book) {
    const card = document.createElement("a");
    card.className = "featured-card";
    card.href = book.page;

    const cover = document.createElement("div");
    cover.className = "book-cover";

    if (book.cover) {
        const image = document.createElement("img");
        image.src = book.cover;
        image.alt = `${book.title} cover`;
        image.loading = "lazy";
        cover.appendChild(image);
    } else {
        const placeholder = document.createElement("span");
        placeholder.className = "cover-placeholder";
        placeholder.textContent = "✦";
        cover.appendChild(placeholder);
    }

    const category = document.createElement("p");
    category.className = "book-category";
    category.textContent = book.category;

    const title = document.createElement("h3");
    title.textContent = book.title;

    const description = document.createElement("p");
    description.textContent = book.synopsis || "";

    card.append(cover, category, title, description);
    return card;
}

function renderFeaturedBooks(books) {
    const container = document.getElementById("featuredBooks");
    container.innerHTML = "";

    const featured = books.filter(book =>
        book.status === "available" &&
        !book.lockedUntilAllComplete &&
        book.featured
    );

    if (!featured.length) {
        container.innerHTML = '<p class="empty-state">No featured publications are currently available.</p>';
        return;
    }

    featured.forEach(book => container.appendChild(createFeaturedCard(book)));
}

function renderContinueReading(books) {
    const container = document.getElementById("continueReading");
    const completed = getHomeCompleted();
    const progress = getHomeProgress();

    const availableBooks = books.filter(book =>
        book.status === "available" && !book.lockedUntilAllComplete
    );

    const nextBook = availableBooks.find(book => !completed.includes(book.id));

    if (!nextBook) {
        container.innerHTML = `
            <div class="continue-placeholder">
                <span class="continue-symbol">✧</span>
                <div>
                    <h3>You've finished the available publications.</h3>
                    <p>New reading editions will appear here when they are released.</p>
                </div>
                <a href="books/index.html" class="button button-outline">
                    Browse the catalogue
                </a>
            </div>
        `;
        return;
    }

    const saved = progress[nextBook.id];
    const hasStarted = Boolean(saved);
    const chapterLabel = hasStarted
        ? (saved.chapterLabel || homeChapterLabel(nextBook, Number(saved.chapter || 0)))
        : "Not started";

    const readingDetail = hasStarted
        ? `Last chapter read: ${chapterLabel}. Last read ${formatHomeDate(saved.lastRead, true)}.`
        : "Your reading progress will appear here after you begin.";

    container.innerHTML = `
        <div class="continue-active">
            <div class="continue-cover">✦</div>
            <div>
                <p class="continue-meta">${hasStarted ? "YOUR READING PROGRESS" : "AVAILABLE PUBLICATION"}</p>
                <h3>${nextBook.title}</h3>
                <p>${readingDetail}</p>
            </div>
            <div class="continue-actions">
                <a href="${nextBook.page}" class="button">${hasStarted ? "Continue" : "View book"} →</a>
                <a href="books/index.html" class="text-link">View catalogue</a>
            </div>
        </div>
    `;
}

document.addEventListener("DOMContentLoaded", async () => {
    try {
        const books = await getBookData();
        renderFeaturedBooks(books);
        renderContinueReading(books);
    } catch (error) {
        console.error(error);
        document.getElementById("featuredBooks").innerHTML =
            '<p class="empty-state">Publications could not be loaded.</p>';
        document.getElementById("continueReading").innerHTML =
            '<p class="empty-state">Reading information could not be loaded.</p>';
    }
});
