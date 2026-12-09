let galleryData = { categories: [], items: [] };
let activeGalleryCategory = "all";
let activeGalleryIndex = 0;
let visibleGalleryItems = [];

const galleryGrid = document.getElementById("galleryGrid");
const galleryFilters = document.getElementById("galleryFilters");
const lightbox = document.getElementById("galleryLightbox");

async function loadGallery() {
    const response = await fetch("../data/gallery.json");
    if (!response.ok) throw new Error("Unable to load gallery data.");
    galleryData = await response.json();
    renderGalleryFilters();
    renderGallery();
}

function renderGalleryFilters() {
    galleryFilters.innerHTML = "";

    const filters = [{ id: "all", title: "All" }, ...galleryData.categories];

    filters.forEach(category => {
        const button = document.createElement("button");
        button.className = "gallery-filter";
        button.type = "button";
        button.textContent = category.title;
        button.classList.toggle("active", category.id === activeGalleryCategory);

        button.addEventListener("click", () => {
            activeGalleryCategory = category.id;
            renderGalleryFilters();
            renderGallery();
        });

        galleryFilters.appendChild(button);
    });
}

function renderGallery() {
    galleryGrid.innerHTML = "";

    visibleGalleryItems = galleryData.items.filter(item =>
        activeGalleryCategory === "all" ||
        item.category === activeGalleryCategory
    );

    if (!visibleGalleryItems.length) {
        const empty = document.createElement("div");
        empty.className = "gallery-empty";

        const heading = document.createElement("h2");
        heading.textContent = "The gallery is taking shape.";

        const message = document.createElement("p");
        message.textContent = "Visual material will be added here as the collection develops. Check back for character concepts, locations, and other artwork.";

        empty.append(heading, message);
        galleryGrid.appendChild(empty);
        return;
    }

    visibleGalleryItems.forEach((item, index) => {
        const card = document.createElement("button");
        card.className = "gallery-card";
        card.type = "button";

        const image = document.createElement("img");
        image.src = `../${item.image}`;
        image.alt = item.alt || item.title || "Gallery image";
        image.loading = "lazy";

        const copy = document.createElement("div");
        copy.className = "gallery-card-copy";

        const title = document.createElement("h2");
        title.textContent = item.title || "Untitled";

        const description = document.createElement("p");
        description.textContent = item.description || "";

        copy.append(title, description);
        card.append(image, copy);
        card.addEventListener("click", () => openLightbox(index));
        galleryGrid.appendChild(card);
    });
}

function openLightbox(index) {
    if (!visibleGalleryItems.length) return;
    activeGalleryIndex = index;
    updateLightbox();
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("lightboxClose").focus();
}

function updateLightbox() {
    const item = visibleGalleryItems[activeGalleryIndex];
    if (!item) return;

    const image = document.getElementById("lightboxImage");
    image.src = `../${item.image}`;
    image.alt = item.alt || item.title || "Gallery image";
    document.getElementById("lightboxTitle").textContent = item.title || "Untitled";
    document.getElementById("lightboxDescription").textContent = item.description || "";

    const multiple = visibleGalleryItems.length > 1;
    document.getElementById("lightboxPrevious").hidden = !multiple;
    document.getElementById("lightboxNext").hidden = !multiple;
}

function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
}

document.getElementById("lightboxClose").addEventListener("click", closeLightbox);
document.getElementById("lightboxPrevious").addEventListener("click", () => {
    activeGalleryIndex = (activeGalleryIndex - 1 + visibleGalleryItems.length) % visibleGalleryItems.length;
    updateLightbox();
});
document.getElementById("lightboxNext").addEventListener("click", () => {
    activeGalleryIndex = (activeGalleryIndex + 1) % visibleGalleryItems.length;
    updateLightbox();
});

lightbox.addEventListener("click", event => {
    if (event.target === lightbox) closeLightbox();
});

document.addEventListener("keydown", event => {
    if (lightbox.hidden) return;
    if (event.key === "Escape") closeLightbox();
    if (event.key === "ArrowLeft" && visibleGalleryItems.length > 1) {
        document.getElementById("lightboxPrevious").click();
    }
    if (event.key === "ArrowRight" && visibleGalleryItems.length > 1) {
        document.getElementById("lightboxNext").click();
    }
});

document.addEventListener("DOMContentLoaded", async () => {
    try {
        await loadGallery();
    } catch (error) {
        console.error(error);
        galleryGrid.textContent = "The gallery could not be loaded.";
    }
});
