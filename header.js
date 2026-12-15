
(() => {
    const header = document.createElement("header");

    header.id = "site-header";

    header.innerHTML = `
        <a class="brand" href="/">
            <img src="/logo.png" class="brand-logo" alt="">
            <span>RoLiIceCream</span>
        </a>

        <nav aria-label="Main navigation">
            <a href="/">Home</a>
            <a href="/projects/">Projects</a>
            <a href="/labs/">Labs</a>
            <a href="/arcade/">Arcade</a>
            <a href="/about/">About</a>
        </nav>
    `;

    const path = window.location.pathname
        .replace(/index\.html$/, "")
        .replace(/\/+$/, "") || "/";

    header.querySelectorAll("nav a").forEach(link => {
        const href = link.getAttribute("href")
            .replace(/\/+$/, "") || "/";

        if (
            path === href ||
            (href !== "/" && path.startsWith(href + "/"))
        ) {
            link.setAttribute("aria-current", "page");
        }
    });

    document.body.prepend(header);
})();
