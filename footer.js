
const footer = document.createElement("footer");

footer.id = "site-footer";

function updateFooter() {
    const year = new Date().getFullYear();

    footer.textContent =
        `© ${year} RoLiIceCream. All rights reserved.`;
}

updateFooter();

document.body.appendChild(footer);

// Check for a new year every minute
setInterval(updateFooter, 60000);
