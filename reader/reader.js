
/* --------------------------------
   READER CONFIGURATION
-------------------------------- */

const progressKey = "starchaser-reading-progress";
const settingsKey = "starchaser-reader-settings";
const completionKey = "starchaser-completed-books";

let book = null;
let currentChapter = 0;
let hideTimer = null;
let scrollSaveTimer = null;
let chapterLoadToken = 0;
let headingObserver = null;

const $ = (id) => document.getElementById(id);

const toolbar = $("readerToolbar");
const controls = $("readerControls");
const menu = $("readerMenu");
const chapterPanel = $("chapterPanel");
const appearancePanel = $("appearancePanel");

const chapterContent = $("chapterContent");
const chapterTitle = $("chapterTitle");
const chapterList = $("chapterList");

const panels = [menu, chapterPanel, appearancePanel];


/* --------------------------------
   PUBLICATION DATA
-------------------------------- */

function getPublicationUrl(path) {
    return new URL(`../${path}`, window.location.href).href;
}

function getBookPageUrl() {
    if (book && book.page) {
        return getPublicationUrl(book.page);
    }

    return "../books/index.html";
}

async function loadPublicationData() {
    const response = await fetch("../data/books.json");

    if (!response.ok) {
        throw new Error("Publication catalogue could not be loaded.");
    }

    const publications = await response.json();

    const params = new URLSearchParams(window.location.search);
    const requestedBookId = params.get("book");

    if (!requestedBookId) {
        throw new Error("No publication was selected.");
    }

    const selectedBook = publications.find(
        publication => publication.id === requestedBookId
    );

    if (!selectedBook) {
        throw new Error("The requested publication could not be found.");
    }

    // Do not reveal titles or contents of publications that have not been released.
    if (selectedBook.status !== "available") {
        throw new Error("This publication is not currently available.");
    }

    if (selectedBook.lockedUntilAllComplete) {
        const completed = (() => {
            try {
                const saved = JSON.parse(localStorage.getItem(completionKey));
                return Array.isArray(saved) ? saved : [];
            } catch {
                return [];
            }
        })();

        const otherBooks = publications.filter(item => item.id !== selectedBook.id);
        const allOthersComplete = otherBooks.every(item => completed.includes(item.id));

        if (!allOthersComplete) {
            throw new Error("This publication is not currently available.");
        }
    }

    book = selectedBook;

    if (!Array.isArray(book.chapters)) {
        book.chapters = [];
    }

    document.title = `${book.title} — Starchaser Archives`;
}

function getChapterLabel(index) {
    const chapter = book.chapters[index];
    const type = (chapter.type || "chapter").toLowerCase();

    if (type === "prologue") {
        return "Prologue";
    }

    if (type === "epilogue") {
        return "Epilogue";
    }

    if (type === "chapter") {
        const chapterNumber = book.chapters
            .slice(0, index + 1)
            .filter(item => (item.type || "chapter").toLowerCase() === "chapter")
            .length;

        return `Chapter ${chapterNumber}`;
    }

    return chapter.title || `Section ${index + 1}`;
}

/* --------------------------------
   READING PROGRESS
-------------------------------- */

function getProgress() {
    try {
        const saved = JSON.parse(localStorage.getItem(progressKey));
        return saved && typeof saved === "object" ? saved : {};
    } catch {
        return {};
    }
}

function saveProgress(updateLastRead = false) {
    if (!book || book.chapters.length === 0) return;

    const progress = getProgress();
    const previous = progress[book.id] || {};
    const chapter = book.chapters[currentChapter];

    progress[book.id] = {
        ...previous,
        chapter: currentChapter,
        chapterTitle: chapter?.title || "",
        chapterLabel: getChapterLabel(currentChapter),
        scroll: window.scrollY,
        lastRead: updateLastRead || !previous.lastRead
            ? new Date().toISOString()
            : previous.lastRead
    };

    localStorage.setItem(progressKey, JSON.stringify(progress));
}

function restoreProgress() {
    if (!book || book.chapters.length === 0) return 0;

    const progress = getProgress();
    const saved = progress[book.id];

    if (saved && Number.isInteger(saved.chapter)) {
        currentChapter = Math.min(
            Math.max(saved.chapter, 0),
            book.chapters.length - 1
        );

        return Number(saved.scroll) || 0;
    }

    return 0;
}


/* --------------------------------
   MARKDOWN RENDERING
-------------------------------- */

function renderMarkdownChapter(markdown, markdownUrl) {
    const rendered = marked.parse(markdown);
    const parsed = new DOMParser().parseFromString(rendered, "text/html");

    parsed.querySelectorAll(".chapter-content img, img").forEach(image => {
        const source = image.getAttribute("src");

        if (source && !/^(?:[a-z]+:|\/\/|#|data:)/i.test(source)) {
            image.src = new URL(source, markdownUrl).href;
        }

        image.loading = "lazy";
        image.decoding = "async";

        const caption = image.getAttribute("title");
        const figure = document.createElement("figure");
        figure.className = "chapter-image";

        const parent = image.parentElement;
        if (parent && parent.tagName === "P" && parent.childElementCount === 1) {
            parent.replaceWith(figure);
        } else {
            image.replaceWith(figure);
        }

        figure.appendChild(image);

        if (caption) {
            const figcaption = document.createElement("figcaption");
            figcaption.textContent = caption;
            figure.appendChild(figcaption);
        }
    });

    chapterContent.innerHTML = "";
    while (parsed.body.firstChild) {
        chapterContent.appendChild(parsed.body.firstChild);
    }
}


/* --------------------------------
   CHAPTER LOADING
-------------------------------- */

async function loadChapter(index, restoreScroll = 0) {
    if (!book || index < 0 || index >= book.chapters.length) {
        return;
    }

    currentChapter = index;

    const chapter = book.chapters[currentChapter];
    const loadToken = ++chapterLoadToken;

    $("bookTitle").textContent = book.title;
    chapterTitle.textContent = chapter.title;
    
    updateToolbarContext();

    $("chapterIndicator").textContent =
    `${getChapterLabel(index)} (${index + 1} of ${book.chapters.length})`;

    chapterContent.innerHTML = "<p>Loading chapter...</p>";
    $("chapterEnd").innerHTML = "";

    updateNavigation();
    renderChapterList();

    try {
        const chapterUrl = getPublicationUrl(chapter.file);
        const response = await fetch(chapterUrl);

        if (!response.ok) {
            throw new Error("Chapter file could not be loaded.");
        }

        const markdown = await response.text();

        // Ignore an older request if another chapter was selected.
        if (loadToken !== chapterLoadToken) return;

        if (window.marked) {
            renderMarkdownChapter(markdown, chapterUrl);
        } else {
            chapterContent.textContent = markdown;
        }

    } catch (error) {
        if (loadToken !== chapterLoadToken) return;

        chapterContent.innerHTML = "";

        const message = document.createElement("p");
        message.textContent = "Unable to load this chapter.";

        const explanation = document.createElement("p");
        explanation.textContent =
            "Please check that the Markdown file exists at:";

        const path = document.createElement("code");
        path.textContent = chapter.file;

        chapterContent.append(message, explanation, path);

        console.error(error);
    }

    if (loadToken !== chapterLoadToken) return;

    updateNavigation();
    renderChapterList();
    renderCompletionButton();

    window.scrollTo({
        top: Number(restoreScroll) || 0,
        behavior: "auto"
    });

    saveProgress(true);
}


/* --------------------------------
   CHAPTER NAVIGATION
-------------------------------- */

function updateNavigation() {
    const total = book?.chapters.length || 0;

    if (total === 0) {
        $("previousChapter").disabled = true;
        $("nextChapter").disabled = true;

        $("chapterIndicator").textContent = "Not available";
        $("progressText").textContent = "No chapters available";
        $("progressBar").style.width = "0%";

        return;
    }

    $("previousChapter").disabled = currentChapter === 0;

    $("nextChapter").disabled =
        currentChapter === total - 1;

    const progress = ((currentChapter + 1) / total) * 100;

    $("progressBar").style.width = `${progress}%`;

    const chapterLabel = getChapterLabel(currentChapter);

    $("progressText").textContent =
        `${chapterLabel} (${currentChapter + 1} of ${total})`;

    $("chapterIndicator").textContent =
        `${chapterLabel} (${currentChapter + 1} of ${total})`;
}

function renderChapterList() {
    chapterList.innerHTML = "";

    if (!book || book.chapters.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No chapters are available yet.";
        chapterList.appendChild(message);
        return;
    }

    book.chapters.forEach((chapter, index) => {
        const button = document.createElement("button");

        const chapterLabel = getChapterLabel(index);

        button.textContent =
            chapter.title.toLowerCase() === chapterLabel.toLowerCase()
                ? chapterLabel
                : `${chapterLabel} — ${chapter.title}`;

        if (index === currentChapter) {
            button.classList.add("active");
        }

        button.addEventListener("click", () => {
            closePanels();
            loadChapter(index);
        });

        chapterList.appendChild(button);
    });
}

$("previousChapter").addEventListener("click", () => {
    if (currentChapter > 0) {
        loadChapter(currentChapter - 1);
    }
});

$("nextChapter").addEventListener("click", () => {
    if (book && currentChapter < book.chapters.length - 1) {
        loadChapter(currentChapter + 1);
    }
});


/* --------------------------------
   BOOK COMPLETION
-------------------------------- */

function getCompletedBooks() {
    try {
        const saved = JSON.parse(localStorage.getItem(completionKey));
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function renderCompletionButton() {
    const end = $("chapterEnd");
    end.innerHTML = "";

    if (!book || book.chapters.length === 0) return;

    const completed = getCompletedBooks().includes(book.id);
    const currentType = (book.chapters[currentChapter]?.type || "chapter").toLowerCase();

    if (currentType !== "epilogue") return;

    if (completed) {
        const message = document.createElement("p");
        message.className = "completion-message";
        message.textContent = "You have marked this book as read.";

        const undo = document.createElement("button");
        undo.className = "reset-button";
        undo.textContent = "Undo completion";

        undo.addEventListener("click", () => {
            const updated = getCompletedBooks().filter(
                id => id !== book.id
            );

            localStorage.setItem(
                completionKey,
                JSON.stringify(updated)
            );

            renderCompletionButton();
        });

        end.append(message, undo);
        return;
    }

    const button = document.createElement("button");
    button.className = "completion-button";
    button.textContent = "Mark book as read";

    button.addEventListener("click", () => {
        const completedBooks = getCompletedBooks();

        if (!completedBooks.includes(book.id)) {
            completedBooks.push(book.id);
        }

        localStorage.setItem(
            completionKey,
            JSON.stringify(completedBooks)
        );

        renderCompletionButton();
    });

    end.appendChild(button);
}


/* --------------------------------
   EMPTY AND INVALID PUBLICATIONS
-------------------------------- */


function showUnavailablePublication(message) {
    $("bookTitle").textContent =
        book?.title || "Publication unavailable";

    chapterTitle.textContent = "";

    // Build the unavailable-publication notice.
    chapterContent.innerHTML = "";

    const notice = document.createElement("section");
    notice.className = "reader-unavailable";

    const label = document.createElement("p");
    label.className = "reader-unavailable-label";
    label.textContent = "STARCHASER ARCHIVES";

    const heading = document.createElement("h2");
    heading.textContent = "Reading edition in preparation";

    const explanation = document.createElement("p");
    explanation.textContent = message;

    const returnLink = document.createElement("a");
    returnLink.className = "reader-unavailable-link";
    returnLink.href = getBookPageUrl();
    returnLink.textContent = "Return to publication details";

    notice.append(label, heading, explanation, returnLink);
    chapterContent.appendChild(notice);

    // Clear chapter completion content.
    $("chapterEnd").innerHTML = "";

    // Disable chapter navigation.
    $("previousChapter").disabled = true;
    $("nextChapter").disabled = true;

    $("chapterIndicator").textContent = "Not available";
    $("progressText").textContent = "No chapters available";
    $("progressBar").style.width = "0%";

    // Update the chapter index.
    chapterList.innerHTML = "";

    const panelMessage = document.createElement("p");
    panelMessage.textContent = "No chapters are available yet.";
    chapterList.appendChild(panelMessage);

    $("toolbarContext").hidden = true;
}



/* --------------------------------
   SCROLLED TITLE CONTEXT
-------------------------------- */

function setupHeadingObserver() {
    if (headingObserver) {
        headingObserver.disconnect();
    }

    const context = $("toolbarContext");
    context.hidden = true;

    if (!("IntersectionObserver" in window)) return;

    headingObserver = new IntersectionObserver(entries => {
        const headingVisible = entries[0].isIntersecting;

        context.hidden = headingVisible;
    }, {
        root: null,
        rootMargin: "-64px 0px 0px 0px",
        threshold: 0
    });

    headingObserver.observe($("bookHeading"));
}

function updateToolbarContext() {
    $("toolbarBookTitle").textContent = book?.title || "";
    $("toolbarChapterTitle").textContent =
        book?.chapters[currentChapter]?.title || "";
}


/* --------------------------------
   READER APPEARANCE
-------------------------------- */

const defaultSettings = {
    fontFamily: "serif",
    fontSize: 19,
    lineSpacing: "1.8",
    readingWidth: "760px",
    theme: "light"
};

function getSettings() {
    try {
        return {
            ...defaultSettings,
            ...JSON.parse(localStorage.getItem(settingsKey))
        };
    } catch {
        return { ...defaultSettings };
    }
}

function saveSettings(settings) {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
}

function applySettings(settings) {
    document.documentElement.style.setProperty(
        "--reader-font",
        settings.fontFamily === "serif"
            ? 'Georgia, "Times New Roman", serif'
            : 'Arial, Helvetica, sans-serif'
    );

    document.documentElement.style.setProperty(
        "--reader-size",
        `${settings.fontSize}px`
    );

    document.documentElement.style.setProperty(
        "--reader-spacing",
        settings.lineSpacing
    );

    document.documentElement.style.setProperty(
        "--reader-width",
        settings.readingWidth
    );

    document.body.classList.toggle(
        "dark-theme",
        settings.theme === "dark"
    );

    $("fontFamily").value = settings.fontFamily;
    $("fontSize").value = settings.fontSize;
    $("fontSizeValue").textContent = `${settings.fontSize}px`;
    $("lineSpacing").value = settings.lineSpacing;
    $("readingWidth").value = settings.readingWidth;
    $("readerTheme").value = settings.theme;
}

function updateSettings() {
    const settings = {
        fontFamily: $("fontFamily").value,
        fontSize: Number($("fontSize").value),
        lineSpacing: $("lineSpacing").value,
        readingWidth: $("readingWidth").value,
        theme: $("readerTheme").value
    };

    $("fontSizeValue").textContent = `${settings.fontSize}px`;

    applySettings(settings);
    saveSettings(settings);
}

[
    "fontFamily",
    "fontSize",
    "lineSpacing",
    "readingWidth",
    "readerTheme"
].forEach(id => {
    $(id).addEventListener("input", updateSettings);
    $(id).addEventListener("change", updateSettings);
});

$("resetAppearance").addEventListener("click", () => {
    applySettings(defaultSettings);
    saveSettings(defaultSettings);
});


/* --------------------------------
   MENU AND PANELS
-------------------------------- */

function closePanels() {
    panels.forEach(panel => panel.hidden = true);
    scheduleHide();
}

function openPanel(panel) {
    panels.forEach(item => item.hidden = true);

    panel.hidden = false;
    showControls(false);
}

$("menuToggle").addEventListener("click", () => {
    if (!menu.hidden) {
        closePanels();
    } else {
        openPanel(menu);
    }
});

$("chapterIndexButton").addEventListener("click", () => {
    openPanel(chapterPanel);
});

$("appearanceButton").addEventListener("click", () => {
    openPanel(appearancePanel);
});

$("openGalleryButton").addEventListener("click", () => {
    saveProgress();
    window.location.href = "../gallery/index.html";
});

document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
        $(button.dataset.close).hidden = true;
        scheduleHide();
    });
});

$("bookInfoButton").addEventListener("click", () => {
    window.location.href = getBookPageUrl();
});

$("exitReaderButton").addEventListener("click", () => {
    saveProgress();
    window.location.href = getBookPageUrl();
});

$("feedbackButton").addEventListener("click", () => {
    window.open(
        "https://forms.gle/CD9HVNZaxgQsKit28",
        "_blank",
        "noopener,noreferrer"
    );
});


/* --------------------------------
   AUTO-HIDING CONTROLS
-------------------------------- */

function showControls(startTimer = true) {
    document.body.classList.remove("controls-hidden");

    clearTimeout(hideTimer);

    if (startTimer) {
        scheduleHide();
    }
}

function scheduleHide() {
    clearTimeout(hideTimer);

    if (panels.some(panel => !panel.hidden)) return;

    hideTimer = setTimeout(() => {
        document.body.classList.add("controls-hidden");
    }, 3000);
}


/* --------------------------------
   MOUSE AND PEN INTERACTION
-------------------------------- */

document.addEventListener("pointermove", event => {
    if (event.pointerType !== "touch") {
        showControls();
    }
});

document.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch") {
        showControls();
    }
});


/* --------------------------------
   TOUCH GESTURE DETECTION
-------------------------------- */

let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;
let touchMoved = false;

const TAP_MOVEMENT_THRESHOLD = 12;
const TAP_TIME_THRESHOLD = 350;

document.addEventListener("touchstart", event => {
    if (event.touches.length !== 1) {
        touchMoved = true;
        return;
    }

    const touch = event.touches[0];

    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    touchStartTime = Date.now();
    touchMoved = false;
}, { passive: true });

document.addEventListener("touchmove", event => {
    if (event.touches.length !== 1) {
        touchMoved = true;
        return;
    }

    const touch = event.touches[0];

    const deltaX = Math.abs(touch.clientX - touchStartX);
    const deltaY = Math.abs(touch.clientY - touchStartY);

    if (
        deltaX > TAP_MOVEMENT_THRESHOLD ||
        deltaY > TAP_MOVEMENT_THRESHOLD
    ) {
        touchMoved = true;
    }
}, { passive: true });

document.addEventListener("touchend", event => {
    if (touchMoved || !event.changedTouches.length) return;

    const elapsed = Date.now() - touchStartTime;

    if (elapsed > TAP_TIME_THRESHOLD) return;

    // Ignore taps on buttons, links, and form controls.
    if (event.target.closest(
        "button, a, input, select, textarea, [role='button']"
    )) {
        return;
    }

    if (document.body.classList.contains("controls-hidden")) {
        showControls();
    } else {
        clearTimeout(hideTimer);

        panels.forEach(panel => panel.hidden = true);

        document.body.classList.add("controls-hidden");
    }
}, { passive: true });

document.addEventListener("touchcancel", () => {
    touchMoved = true;
}, { passive: true });


/* --------------------------------
   KEYBOARD INTERACTION
-------------------------------- */

document.addEventListener("keydown", event => {
    showControls();

    if (event.key === "Escape") {
        closePanels();
    }

    if (
        event.key === "ArrowLeft" &&
        !event.target.matches("input, select, textarea")
    ) {
        if (currentChapter > 0) {
            loadChapter(currentChapter - 1);
        }
    }

    if (
        event.key === "ArrowRight" &&
        !event.target.matches("input, select, textarea")
    ) {
        if (book && currentChapter < book.chapters.length - 1) {
            loadChapter(currentChapter + 1);
        }
    }
});


/* --------------------------------
   SAVE SCROLL POSITION
-------------------------------- */

window.addEventListener("scroll", () => {
    clearTimeout(scrollSaveTimer);

    scrollSaveTimer = setTimeout(() => {
        saveProgress();
    }, 300);
});

window.addEventListener("beforeunload", saveProgress);


/* --------------------------------
   READER ERROR / ACCESS SCREEN
-------------------------------- */

function showReaderError(error) {
    document.title = "Publication Unavailable — Starchaser Archives";
    $("bookTitle").textContent = "Starchaser Archives";
    chapterTitle.textContent = "";
    chapterContent.innerHTML = "";
    $("chapterEnd").innerHTML = "";

    const notice = document.createElement("section");
    notice.className = "reader-unavailable";

    const label = document.createElement("p");
    label.className = "reader-unavailable-label";
    label.textContent = "STARCHASER ARCHIVES";

    const heading = document.createElement("h2");
    heading.textContent = "Publication unavailable";

    const explanation = document.createElement("p");
    explanation.textContent = error?.message || "This publication is not currently available.";

    const returnLink = document.createElement("a");
    returnLink.className = "reader-unavailable-link";
    returnLink.href = "../books/index.html";
    returnLink.textContent = "Return to publications";

    notice.append(label, heading, explanation, returnLink);
    chapterContent.appendChild(notice);

    $("previousChapter").disabled = true;
    $("nextChapter").disabled = true;
    $("chapterIndicator").textContent = "Not available";
    $("progressText").textContent = "No chapters available";
    $("progressBar").style.width = "0%";
    chapterList.innerHTML = "";
    $("toolbarContext").hidden = true;
}


/* --------------------------------
   INITIALIZE READER
-------------------------------- */

async function initializeReader() {
    applySettings(getSettings());

    try {
        await loadPublicationData();

        $("bookTitle").textContent = book.title;

        if (book.chapters.length === 0) {
            showUnavailablePublication(
                "This publication is not yet available in the reader."
            );

            setupHeadingObserver();
            showControls();
            return;
        }

        const savedScroll = restoreProgress();

        updateToolbarContext();

        await loadChapter(currentChapter, savedScroll);

        updateToolbarContext();
        setupHeadingObserver();

        showControls();

    } catch (error) {
        showReaderError(error);
        showControls();
    }
}

initializeReader();
