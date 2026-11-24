const toast = document.querySelector("#toast");
const modal = document.querySelector("#admin-modal");
const confirmButton = document.querySelector("#admin-confirm");
let toastTimer;
let pending = null;

const ACTIONS = {
    "restart-pihole": { title: "RESTART PI-HOLE", text: "DNS stops for a few seconds.", done: "Pi-hole is restarting." },
    "restart-dashboard": { title: "RESTART DASHBOARD", text: "This page reloads when the dashboard is back.", done: "Dashboard is restarting.", reload: true },
    "reboot": { title: "REBOOT THE PI", text: "All services stop. The Pi is offline for about one minute.", done: "The Pi is rebooting.", reload: true },
    "shutdown": { title: "SHUT DOWN THE PI", text: "The Pi powers off. You must unplug and replug it to start it again.", done: "The Pi is shutting down." },
};

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 6000);
}

function formatBytes(bytes) {
    const gib = bytes / 2 ** 30;
    return gib >= 1 ? `${gib.toFixed(1)}G` : `${Math.round(bytes / 2 ** 20)}M`;
}

function formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

async function loadStats() {
    try {
        const response = await fetch("/api/stats", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const s = await response.json();
        const items = [];
        if (s.cpu_percent != null) items.push(["CPU", `${Math.round(s.cpu_percent)}%`]);
        if (s.temp_c != null) items.push(["TEMP", `${s.temp_c.toFixed(1)}°C`]);
        if (s.ram) items.push(["RAM", `${formatBytes(s.ram.used)} / ${formatBytes(s.ram.total)}`]);
        if (s.disk) items.push(["DISK", `${formatBytes(s.disk.used)} / ${formatBytes(s.disk.total)}`]);
        if (s.uptime_s != null) items.push(["UPTIME", formatUptime(s.uptime_s)]);
        document.querySelector("#stats-grid").innerHTML = items
            .map(([k, v]) => `<div class="port-block"><span>${k}</span><strong>${v}</strong></div>`).join("");
        document.querySelector("#stats-note").textContent = "ONLINE";
        return true;
    } catch {
        document.querySelector("#stats-note").textContent = "OFFLINE";
        return false;
    }
}

function waitForReturn() {
    // Wait until the dashboard stops answering, then until it answers again.
    let wentDown = false;
    const started = Date.now();
    const timer = setInterval(async () => {
        const up = await loadStats();
        if (!up) wentDown = true;
        if ((up && wentDown) || Date.now() - started > 180000) {
            clearInterval(timer);
            location.reload();
        }
    }, 3000);
}

document.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-admin]");
    if (button) {
        pending = button.dataset.admin;
        document.querySelector("#admin-modal-title").textContent = ACTIONS[pending].title;
        document.querySelector("#admin-modal-text").textContent = ACTIONS[pending].text;
        modal.hidden = false;
    } else if (event.target === modal || event.target.closest("[data-close]")) {
        modal.hidden = true;
        pending = null;
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") modal.hidden = true;
});

confirmButton.addEventListener("click", async () => {
    const name = pending;
    if (!name) return;
    confirmButton.disabled = true;
    try {
        const response = await fetch(`/api/admin/${name}`, { method: "POST", headers: { "X-Admin-Confirm": name } });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Action failed");
        showToast(ACTIONS[name].done);
        if (ACTIONS[name].reload) setTimeout(waitForReturn, 4000);
    } catch (error) {
        showToast(error.message);
    } finally {
        confirmButton.disabled = false;
        modal.hidden = true;
        pending = null;
    }
});

loadStats();
