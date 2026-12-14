
(() => {
    const header = document.createElement("header");

    header.id = "site-header";

    header.innerHTML = `
        <a class="brand" href="index.html">
            <img src="logo.png" class="brand-logo" alt="">
            <span>RoLiIceCream</span>
        </a>

        <nav aria-label="Main navigation">
            <a href="index.html">Home</a>
            <a href="projects.html">Projects</a>
            <a href="labs.html">Labs</a>
            <a href="arcade.html">Arcade</a>
            <a href="about.html">About</a>
        </nav>
    `;

    // Automatically detect the current page
    const currentPage =
        window.location.pathname.split("/").pop()
        || "index.html";

    header.querySelectorAll("nav a").forEach(link => {
        if (link.getAttribute("href") === currentPage) {
            link.setAttribute("aria-current", "page");
        }
    });

    document.body.prepend(header);
})();
