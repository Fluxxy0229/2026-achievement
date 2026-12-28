const STORAGE_KEY = "littleWins2026Users";
const SESSION_KEY = "littleWins2026ActiveUser";
const colors = [
    { id: "rose", name: "Terracotta", value: "#c98c70" },
    { id: "lavender", name: "Slate blue", value: "#849eae" },
    { id: "peach", name: "Warm sand", value: "#d5b991" },
    { id: "mint", name: "Sage", value: "#9eae96" },
    { id: "vanilla", name: "Buttercream", value: "#dfcc91" },
    { id: "blueberry", name: "Deep teal", value: "#6f9992" }
];
const styles = [
    { id: "classic", label: "Classic" },
    { id: "sprinkles", label: "Sprinkles" },
    { id: "berries", label: "Berries" },
    { id: "layered", label: "Layered" },
    { id: "stars", label: "Stars" },
    { id: "flowers", label: "Flowers" },
    { id: "hearts", label: "Hearts" }
];
const elements = {
    welcome: document.querySelector("#welcomeView"),
    cake: document.querySelector("#cakeView"),
    community: document.querySelector("#communityView"),
    account: document.querySelector("#accountArea"),
    loginForm: document.querySelector("#loginForm"),
    nickname: document.querySelector("#nickname"),
    loginError: document.querySelector("#loginError"),
    cakeForm: document.querySelector("#cakeForm"),
    cakeStage: document.querySelector("#cakeStage"),
    frostingOptions: document.querySelector("#frostingOptions"),
    styleOptions: document.querySelector("#styleOptions"),
    cakeWrap: document.querySelector("#cakeWrap"),
    cakeTop: document.querySelector("#cakeTop"),
    cakeBody: document.querySelector("#cakeBody"),
    cakeDecoration: document.querySelector("#cakeDecoration"),
    achievementInput: document.querySelector("#achievementInput"),
    achievementList: document.querySelector("#achievementList"),
    achievementSticks: document.querySelector("#achievementSticks"),
    noteLength: document.querySelector("#noteLength"),
    creatorName: document.querySelector("#creatorName"),
    greeting: document.querySelector("#greetingTitle"),
    gallery: document.querySelector("#galleryGrid"),
    galleryCount: document.querySelector("#galleryCount"),
    search: document.querySelector("#gallerySearch"),
    empty: document.querySelector("#emptyGallery"),
    emptyTitle: document.querySelector("#emptyTitle"),
    emptyDescription: document.querySelector("#emptyDescription"),
    emptyAction: document.querySelector("#emptyAction"),
    saveStatus: document.querySelector("#saveStatus"),
    removeCake: document.querySelector("#removeCakeButton"),
    toast: document.querySelector("#toast")
};
let activeUsername = null;
let currentCake = defaultCake();
let toastTimeout;
let selectedAchievementIndex = -1;
let cloudAvailable = false;

function defaultCake() {
    return { color: "rose", style: "sprinkles", achievements: [], updatedAt: Date.now() };
}

function cakeColorValue(cake) {
    const preset = colors.find(color => color.id === cake.color);
    if (preset) return preset.value;
    return /^#[\da-f]{6}$/i.test(cake.color || "") ? cake.color : colors[0].value;
}

function createRandomCakeDecorations(decoration, style, seed) {
    if (!["stars", "flowers", "hearts"].includes(style)) return;
    decoration.replaceChildren();
    const symbols = { stars: ["✦", "✧", "★", "✩"], flowers: ["✿", "❀", "✾", "✽"], hearts: ["♥", "♡", "❤", "❥"] };
    const palettes = { stars: ["#fff1ad", "#fff9e6", "#d8edf0", "#f3d3a9", "#e9d9f4"], flowers: ["#fff0e7", "#f2d8e8", "#fff5bf", "#d7eddf", "#e0e6fb"], hearts: ["#ffe3e7", "#fff6ef", "#f2cbd7", "#e8dff3", "#f4e8bd"] };
    let state = [...String(seed || "cake")].reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
    const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
    const positions = [];
    for (let index = 0; index < 11; index += 1) {
        const mark = document.createElement("span");
        mark.className = "cake-decoration-mark";
        mark.textContent = symbols[style][Math.floor(random() * symbols[style].length)];
        let point = { x: 10, y: 15 };
        let attempts = 0;
        do {
            point = { x: 10 + random() * 80, y: 14 + random() * 68 };
            attempts += 1;
        } while (attempts < 30 && positions.some(existing => Math.hypot(existing.x - point.x, existing.y - point.y) < 19));
        positions.push(point);
        mark.style.left = `${point.x}%`;
        mark.style.top = `${point.y}%`;
        mark.style.color = palettes[style][Math.floor(random() * palettes[style].length)];
        mark.style.setProperty("--mark-tilt", `${Math.round(random() * 36 - 18)}deg`);
        mark.style.setProperty("--mark-size", `${10 + Math.round(random() * 9)}px`);
        decoration.append(mark);
    }
}

function normalizeCake(cake) {
    const normalized = { ...defaultCake(), ...(cake || {}) };
    if (!Array.isArray(normalized.achievements)) {
        normalized.achievements = normalized.note ? [String(normalized.note)] : [];
    }
    normalized.achievements = normalized.achievements.map(item => String(item).trim().slice(0, 150)).filter(Boolean);
    delete normalized.note;
    delete normalized.candles;
    return normalized;
}

function readUsers() {
    try {
        const users = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        return users && typeof users === "object" && !Array.isArray(users) ? users : {};
    } catch {
        return {};
    }
}

function writeUsers(users) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
}

async function requestCloudUsers() {
    const response = await fetch("/api/cakes", { cache: "no-store" });
    if (!response.ok) throw new Error("Cake storage is unavailable.");
    const result = await response.json();
    return result.users && typeof result.users === "object" ? result.users : {};
}

async function saveCloudUser(nickname, user) {
    const response = await fetch("/api/cakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname, cake: normalizeCake(user.cake), likes: user.likes || [] })
    });
    if (!response.ok) throw new Error("Cake storage is unavailable.");
    return response.json();
}

async function deleteCloudUser(nickname) {
    const response = await fetch("/api/cakes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname })
    });
    if (!response.ok) throw new Error("Cake storage is unavailable.");
    return response.json();
}

async function syncUsersFromCloud() {
    const remoteUsers = await requestCloudUsers();
    cloudAvailable = true;
    const localUsers = readUsers();
    for (const [nickname, user] of Object.entries(localUsers)) {
        const exists = Object.keys(remoteUsers).some(remoteName => nameKey(remoteName) === nameKey(nickname));
        if (!exists && user?.cake) {
            await saveCloudUser(nickname, user);
            remoteUsers[nickname] = { cake: normalizeCake(user.cake), likes: Array.isArray(user.likes) ? user.likes : [] };
        }
    }
    writeUsers(remoteUsers);
    return remoteUsers;
}

function normalizeName(name) {
    return name.trim().replace(/\s+/g, " ");
}

function nameKey(name) {
    return normalizeName(name).toLocaleLowerCase();
}

function switchView(view) {
    const signedIn = Boolean(activeUsername);
    elements.welcome.hidden = signedIn || view === "community";
    elements.cake.hidden = !signedIn || view === "community";
    elements.community.hidden = view !== "community";
    document.querySelectorAll(".nav-link").forEach(button => {
        const selected = button.dataset.view === view;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-current", selected ? "page" : "false");
    });
    if (view === "my-cake" && signedIn) requestAnimationFrame(renderCake);
    if (view === "community") renderGallery(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderAccount() {
    elements.account.replaceChildren();
    if (!activeUsername) return;
    const chip = document.createElement("div");
    chip.className = "account-chip";
    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.textContent = [...activeUsername][0].toLocaleUpperCase();
    const name = document.createElement("span");
    name.className = "account-name";
    name.textContent = activeUsername;
    const signOut = document.createElement("button");
    signOut.className = "logout-button";
    signOut.type = "button";
    signOut.textContent = "Sign out";
    signOut.addEventListener("click", signOutUser);
    chip.append(avatar, name, signOut);
    elements.account.append(chip);
}

async function signIn(name) {
    let users;
    try {
        users = await syncUsersFromCloud();
    } catch {
        cloudAvailable = false;
        users = readUsers();
    }
    const key = nameKey(name);
    const foundKey = Object.keys(users).find(existing => nameKey(existing) === key);
    activeUsername = foundKey || name;
    selectedAchievementIndex = -1;
    if (!users[activeUsername]) {
        users[activeUsername] = { cake: defaultCake(), likes: [] };
        if (cloudAvailable) {
            try {
                await saveCloudUser(activeUsername, users[activeUsername]);
            } catch {
                cloudAvailable = false;
            }
        }
        writeUsers(users);
    }
    currentCake = normalizeCake(users[activeUsername].cake);
    localStorage.setItem(SESSION_KEY, activeUsername);
    elements.loginError.textContent = "";
    renderAccount();
    renderCustomizer();
    renderCake();
    switchView("my-cake");
    if (!cloudAvailable) showToast("Cloud storage isn’t connected yet. This cake is saved on this device only.");
}

function signOutUser() {
    activeUsername = null;
    selectedAchievementIndex = -1;
    localStorage.removeItem(SESSION_KEY);
    renderAccount();
    switchView("my-cake");
}

function renderCustomizer() {
    elements.frostingOptions.replaceChildren();
    colors.forEach(color => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "swatch-button";
        button.style.backgroundColor = color.value;
        button.title = color.name;
        button.setAttribute("aria-label", `${color.name} frosting`);
        button.setAttribute("aria-pressed", String(currentCake.color === color.id));
        button.addEventListener("click", () => {
            currentCake.color = color.id;
            renderCustomizer();
            renderCake();
        });
        elements.frostingOptions.append(button);
    });
    const customOption = document.createElement("label");
    customOption.className = "custom-frosting-picker";
    const customColor = document.createElement("input");
    customColor.type = "color";
    customColor.value = cakeColorValue(currentCake);
    customColor.setAttribute("aria-label", "Choose a custom frosting color");
    const customIcon = document.createElement("i");
    customIcon.className = "fa-solid fa-palette";
    customOption.style.setProperty("--custom-frosting", customColor.value);
    customOption.classList.toggle("is-selected", !colors.some(color => color.id === currentCake.color));
    customColor.addEventListener("input", () => {
        currentCake.color = customColor.value;
        customOption.style.setProperty("--custom-frosting", customColor.value);
        customOption.classList.add("is-selected");
        elements.frostingOptions.querySelectorAll(".swatch-button").forEach(button => button.setAttribute("aria-pressed", "false"));
        renderCake();
    });
    customOption.append(customColor, customIcon);
    elements.frostingOptions.append(customOption);
    elements.styleOptions.replaceChildren();
    styles.forEach(style => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "style-button";
        button.textContent = style.label;
        button.setAttribute("aria-pressed", String(currentCake.style === style.id));
        button.addEventListener("click", () => {
            currentCake.style = style.id;
            renderCustomizer();
            renderCake();
        });
        elements.styleOptions.append(button);
    });
    elements.achievementInput.value = "";
    elements.noteLength.textContent = "0/150";
    renderAchievementList();
}

function renderAchievementList() {
    elements.achievementList.replaceChildren();
    currentCake.achievements.forEach((achievement, index) => {
        const item = document.createElement("div");
        item.className = "achievement-item";
        const label = document.createElement("span");
        label.textContent = achievement;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-achievement-button";
        remove.setAttribute("aria-label", `Remove achievement: ${achievement}`);
        remove.innerHTML = "<i class=\"fa-solid fa-xmark\"></i>";
        remove.addEventListener("click", () => {
            currentCake.achievements.splice(index, 1);
            if (selectedAchievementIndex === index) selectedAchievementIndex = -1;
            else if (selectedAchievementIndex > index) selectedAchievementIndex -= 1;
            renderAchievementList();
            renderCake();
        });
        item.append(label, remove);
        elements.achievementList.append(item);
    });
}

function renderCake() {
    const color = cakeColorValue(currentCake);
    elements.cakeWrap.style.setProperty("--frosting", color);
    elements.cakeTop.style.setProperty("--frosting", color);
    elements.cakeBody.style.setProperty("--frosting", color);
    elements.cakeWrap.className = `cake-wrap style-${currentCake.style}`;
    elements.cakeDecoration.className = `cake-decoration style-${currentCake.style}`;
    createRandomCakeDecorations(elements.cakeDecoration, currentCake.style, `${currentCake.updatedAt || 0}-${currentCake.achievements.join("|")}`);
    renderAchievementSticks(elements.achievementSticks, currentCake.achievements, elements.cakeStage, false);
    elements.creatorName.textContent = activeUsername || "you";
    elements.greeting.textContent = `A cake for ${activeUsername || "your"}’s wins.`;
}

function addAchievement() {
    const achievement = elements.achievementInput.value.trim().slice(0, 150);
    if (!achievement) {
        elements.achievementInput.focus();
        return;
    }
    currentCake.achievements.push(achievement);
    elements.achievementInput.value = "";
    elements.noteLength.textContent = "0/150";
    elements.saveStatus.textContent = "Achievement added. Save your cake to keep it.";
    renderAchievementList();
    renderCake();
    elements.achievementInput.focus();
}

function renderAchievementSticks(container, achievements, stage, compact) {
    container.replaceChildren();
    const width = container.clientWidth || container.getBoundingClientRect().width || (compact ? 132 : 215);
    const stickWidth = compact ? 58 : 84;
    const perRow = 3;
    const rows = Math.max(1, Math.ceil(achievements.length / perRow));
    const rowStep = compact ? 35 : 38;
    stage.style.height = compact ? `${160 + rows * 54}px` : `${282 + rows * 58}px`;
    container.style.height = `${rows * rowStep + (compact ? 43 : 50)}px`;
    if (!compact) {
        container.style.top = `calc(100% - ${192 + (rows - 1) * rowStep}px)`;
    } else {
        container.style.top = `calc(100% - ${140 + (rows - 1) * rowStep}px)`;
    }
    achievements.forEach((achievement, index) => {
        const stick = document.createElement("button");
        stick.type = "button";
        stick.className = "achievement-stick";
        stick.title = achievement;
        const row = Math.floor(index / perRow);
        const column = index % perRow;
        const rowCount = Math.min(perRow, achievements.length - row * perRow);
        const maximumStep = Math.max(0, width - stickWidth - 14) / Math.max(1, rowCount - 1);
        const step = rowCount > 1 ? Math.min(compact ? 40 : 54, maximumStep) : 0;
        const rowWidth = stickWidth + step * (rowCount - 1);
        const left = (width - rowWidth) / 2 + column * step;
        const centeredColumn = column - (rowCount - 1) / 2;
        const fanAngle = centeredColumn * (rowCount > 1 ? Math.min(7, 32 / (rowCount - 1)) : 0);
        const fanRise = Math.abs(centeredColumn) * 3;
        stick.style.left = `${left}px`;
        stick.style.top = `${row * rowStep + fanRise}px`;
        stick.style.width = `${stickWidth}px`;
        stick.style.setProperty("--stick-tilt", `${fanAngle}deg`);
        const selectedIndex = compact ? Number(container.dataset.selectedIndex || -1) : selectedAchievementIndex;
        const selected = index === selectedIndex;
        stick.setAttribute("aria-expanded", String(selected));
        stick.setAttribute("aria-label", `${selected ? "Close" : "Read"} achievement: ${achievement}`);
        if (selected) {
            stick.classList.add("is-selected");
            stick.style.left = `${Math.max(0, (width - Math.min(compact ? 120 : 180, width - 12)) / 2)}px`;
            stick.style.top = "10px";
            stick.style.width = `${Math.min(compact ? 120 : 180, width - 12)}px`;
        }
        const pin = document.createElement("span");
        pin.className = "note-pin";
        const text = document.createElement("span");
        text.className = "achievement-stick-text";
        text.textContent = achievement;
        stick.append(pin, text);
        stick.addEventListener("click", () => {
            const nextIndex = selected ? -1 : index;
            if (compact) container.dataset.selectedIndex = String(nextIndex);
            else selectedAchievementIndex = nextIndex;
            renderAchievementSticks(container, achievements, stage, compact);
        });
        container.append(stick);
    });
}

async function saveCake(event) {
    event.preventDefault();
    if (!activeUsername) return;
    const users = readUsers();
    const key = Object.keys(users).find(existing => nameKey(existing) === nameKey(activeUsername)) || activeUsername;
    currentCake.achievements = currentCake.achievements.map(item => item.trim().slice(0, 150)).filter(Boolean);
    currentCake.updatedAt = Date.now();
    users[key] = users[key] || { cake: defaultCake(), likes: [] };
    users[key].cake = { ...currentCake };
    users[key].likes = Array.isArray(users[key].likes) ? users[key].likes : [];
    try {
        if (cloudAvailable) await saveCloudUser(key, users[key]);
        else throw new Error("Cloud storage is unavailable.");
        writeUsers(users);
        elements.saveStatus.textContent = "Your cake is saved. Look at you go!";
        showToast("Your 2026 cake is saved!");
        renderCake();
    } catch {
        cloudAvailable = false;
        try {
            writeUsers(users);
            elements.saveStatus.textContent = "Saved on this device. Cloud storage is unavailable.";
        } catch {
            elements.saveStatus.textContent = "Could not save in this browser. Check storage settings.";
        }
    }
}

async function removeCake() {
    if (!activeUsername) return;
    if (!window.confirm("Remove your cake and all its achievements from the community? This cannot be undone.")) return;
    const nickname = activeUsername;
    if (cloudAvailable) {
        try {
            await deleteCloudUser(nickname);
        } catch {
            elements.saveStatus.textContent = "Could not remove your public cake. Please try again when cloud storage is available.";
            return;
        }
    }
    const users = readUsers();
    const key = Object.keys(users).find(existing => nameKey(existing) === nameKey(nickname));
    if (key) delete users[key];
    writeUsers(users);
    localStorage.removeItem(SESSION_KEY);
    activeUsername = null;
    currentCake = defaultCake();
    selectedAchievementIndex = -1;
    renderAccount();
    switchView("my-cake");
    if (cloudAvailable) showToast("Your cake and achievements were removed.");
    else showToast("Your cake was removed from this device. Cloud storage is unavailable.");
}

function makeGalleryCake(cake) {
    const stage = document.createElement("div");
    stage.className = "gallery-cake-stage";
    stage.tabIndex = 0;
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "Cake preview. Click the cake to read an achievement note.");
    const wrap = document.createElement("div");
    wrap.className = `cake-wrap style-${cake.style}`;
    const top = document.createElement("div");
    top.className = "cake-top";
    ["drip-one", "drip-two", "drip-three"].forEach(name => {
        const drip = document.createElement("div");
        drip.className = `frosting-drip ${name}`;
        top.append(drip);
    });
    const body = document.createElement("div");
    body.className = "cake-body";
    const decoration = document.createElement("div");
    decoration.className = `cake-decoration style-${cake.style}`;
    createRandomCakeDecorations(decoration, cake.style, `${cake.updatedAt || 0}-${cake.achievements.join("|")}`);
    body.append(decoration);
    const plate = document.createElement("div");
    plate.className = "cake-plate";
    const color = cakeColorValue(cake);
    [wrap, top, body].forEach(item => item.style.setProperty("--frosting", color));
    wrap.append(top, body, plate);
    const shadow = document.createElement("div");
    shadow.className = "cake-shadow";
    const sticks = document.createElement("div");
    sticks.className = "achievement-sticks gallery-achievement-sticks";
    stage.append(wrap, shadow, sticks);
    const selectFirstAchievement = () => {
        if (!cake.achievements.length) return;
        sticks.dataset.selectedIndex = "0";
        renderAchievementSticks(sticks, cake.achievements, stage, true);
    };
    stage.addEventListener("click", event => {
        if (event.target.closest(".achievement-stick")) return;
        selectFirstAchievement();
    });
    stage.addEventListener("keydown", event => {
        if (event.target === stage && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            selectFirstAchievement();
        }
    });
    return stage;
}

async function renderGallery(syncCloud = false) {
    let users = readUsers();
    if (syncCloud) {
        try {
            users = await syncUsersFromCloud();
        } catch {
            cloudAvailable = false;
            users = readUsers();
        }
    }
    const entries = Object.entries(users).filter(([, user]) => user?.cake);
    const term = elements.search.value.trim().toLocaleLowerCase();
    const visible = entries.filter(([name]) => name.toLocaleLowerCase().includes(term));
    elements.gallery.replaceChildren();
    elements.galleryCount.textContent = `${entries.length} ${entries.length === 1 ? "cake" : "cakes"}`;
    elements.empty.hidden = visible.length > 0;
    elements.gallery.hidden = visible.length === 0;
    const isSearchEmpty = entries.length > 0 && visible.length === 0;
    elements.emptyTitle.textContent = isSearchEmpty ? "No cake by that nickname." : entries.length ? "No cakes match that search." : "Your community is warming up.";
    elements.emptyDescription.textContent = isSearchEmpty ? "Try another nickname to find their little wins." : entries.length ? "Try a different nickname." : "Make the first cake and let the little wins begin.";
    elements.emptyAction.hidden = entries.length > 0;
    visible.sort((a, b) => (b[1].cake.updatedAt || 0) - (a[1].cake.updatedAt || 0));
    visible.forEach(([name, user]) => {
        const cake = normalizeCake(user.cake);
        const card = document.createElement("article");
        card.className = "gallery-card";
        const top = document.createElement("div");
        top.className = "gallery-card-top";
        const owner = document.createElement("div");
        owner.className = "gallery-owner";
        const avatar = document.createElement("span");
        avatar.className = "avatar";
        avatar.textContent = [...name][0].toLocaleUpperCase();
        avatar.style.backgroundColor = colors[hashName(name) % colors.length].value;
        const label = document.createElement("span");
        label.textContent = name;
        const year = document.createElement("span");
        year.className = "gallery-year";
        year.textContent = "2026";
        owner.append(avatar, label);
        top.append(owner, year);
        const like = document.createElement("button");
        like.type = "button";
        like.className = "gallery-like";
        const likes = Array.isArray(user.likes) ? user.likes : [];
        const isLiked = Boolean(activeUsername && likes.some(item => nameKey(item) === nameKey(activeUsername)));
        like.classList.toggle("liked", isLiked);
        like.innerHTML = `<i class="fa-solid fa-heart"></i> ${likes.length}`;
        like.setAttribute("aria-label", `${isLiked ? "Unlike" : "Like"} ${name}’s cake`);
        like.addEventListener("click", () => {
            if (!activeUsername) {
                showToast("Sign in with your nickname to like a cake.");
                return;
            }
            toggleLike(name);
        });
        const note = document.createElement("div");
        note.className = "gallery-card-note";
        const noteIcon = document.createElement("i");
        noteIcon.className = "fa-solid fa-quote-left";
        const noteLabel = document.createElement("span");
        noteLabel.textContent = `${cake.achievements.length} ${cake.achievements.length === 1 ? "achievement" : "achievements"}`;
        note.append(noteIcon, noteLabel, like);
        const cakeStage = makeGalleryCake(cake);
        card.append(top, cakeStage, note);
        elements.gallery.append(card);
        renderAchievementSticks(cakeStage.querySelector(".gallery-achievement-sticks"), cake.achievements, cakeStage, true);
    });
}

function hashName(name) {
    return [...name].reduce((total, character) => total + character.charCodeAt(0), 0);
}

async function toggleLike(name) {
    if (!activeUsername) return;
    const users = readUsers();
    const key = Object.keys(users).find(existing => nameKey(existing) === nameKey(name));
    if (!key) return;
    const likes = Array.isArray(users[key].likes) ? users[key].likes : [];
    const existing = likes.find(item => nameKey(item) === nameKey(activeUsername));
    users[key].likes = existing ? likes.filter(item => nameKey(item) !== nameKey(activeUsername)) : [...likes, activeUsername];
    try {
        if (cloudAvailable) await saveCloudUser(key, users[key]);
        writeUsers(users);
    } catch {
        cloudAvailable = false;
        writeUsers(users);
    }
    renderGallery();
}

function showToast(message) {
    clearTimeout(toastTimeout);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimeout = setTimeout(() => elements.toast.classList.remove("is-visible"), 2400);
}

elements.loginForm.addEventListener("submit", event => {
    event.preventDefault();
    const nickname = normalizeName(elements.nickname.value);
    if (nickname.length < 2) {
        elements.loginError.textContent = "Use at least 2 characters for your nickname.";
        elements.nickname.focus();
        return;
    }
    if (!/^[\p{L}\p{N}_. -]{2,24}$/u.test(nickname)) {
        elements.loginError.textContent = "Use letters, numbers, spaces, dots, underscores, or hyphens.";
        elements.nickname.focus();
        return;
    }
    signIn(nickname);
});

elements.cakeForm.addEventListener("submit", saveCake);
elements.removeCake.addEventListener("click", removeCake);
document.querySelector("#addAchievementButton").addEventListener("click", addAchievement);
elements.achievementInput.addEventListener("input", () => {
    elements.noteLength.textContent = `${elements.achievementInput.value.length}/150`;
});
elements.achievementInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        addAchievement();
    }
});
document.querySelectorAll(".nav-link").forEach(button => button.addEventListener("click", () => switchView(button.dataset.view)));
document.querySelector("#shareViewButton").addEventListener("click", () => switchView("community"));
document.querySelector("#backToCakeButton").addEventListener("click", () => switchView("my-cake"));
elements.search.addEventListener("input", () => renderGallery());
elements.emptyAction.addEventListener("click", () => switchView("my-cake"));

async function initializeApp() {
    switchView("my-cake");
    const rememberedUsername = localStorage.getItem(SESSION_KEY);
    let users = readUsers();
    try {
        users = await syncUsersFromCloud();
    } catch {
        cloudAvailable = false;
        users = readUsers();
    }
    if (!rememberedUsername) return;
    const key = Object.keys(users).find(name => nameKey(name) === nameKey(rememberedUsername));
    if (!key) {
        localStorage.removeItem(SESSION_KEY);
        return;
    }
    activeUsername = key;
    currentCake = normalizeCake(users[key].cake);
    renderAccount();
    renderCustomizer();
    renderCake();
    switchView("my-cake");
}

initializeApp();
