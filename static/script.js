/* ============================================================
   ARISE SYSTEM 5.0
   COMPLETE PLAYER MANAGEMENT ENGINE
   Flask + SQLite Compatible
============================================================ */

"use strict";


/* ============================================================
   01. CONFIGURATION
============================================================ */

const ARISE_CONFIG = Object.freeze({

    name: "ARISE SYSTEM",

    version: "5.0",

    maxPlayers: 3,

    api: {
        register: "/api/register",
        players: "/api/players",
        database: "/api/database",
        missions: "/api/missions",
        save: "/api/save",
        complete: "/api/complete",
        player: "/api/player/",
        store: "/api/store",
        buy: "/api/buy",
        equip: "/api/equip",
        workout: "/api/workout"
    },

    storage: {
        player: "ARISE_PLAYER",
        sound: "ARISE_SOUND",
        voice: "ARISE_VOICE"
    },

    autosaveDelay: 500,

    refreshInterval: 60000

});


/* ============================================================
   02. GLOBAL STATE
============================================================ */

let player = null;

let missions = [];

let storeItems = [];

let databaseInfo = null;

let registeredPlayers = [];

let soundEnabled = true;

let voiceEnabled = true;

let audioContext = null;

let notificationTimer = null;

let clockTimer = null;

let autosaveTimer = null;

let dailyRefreshTimer = null;

let isSaving = false;

let pendingSave = false;

let saveVersion = 0;

let currentPage = "dashboard";

let currentWorkout = "beginner";

let speechInstance = null;

let isInitialized = false;


/* ============================================================
   03. DEFAULT PLAYER
============================================================ */

function createDefaultPlayer(name = "Player") {

    return {

        name,

        level: 1,

        xp: 0,

        next_xp: 500,

        total_xp: 0,

        rank: "E",

        completed: [],

        completed_date: getLocalDateKey(),

        strength: 10,

        stamina: 10,

        focus: 10,

        discipline: 10,

        consistency: 10,

        inventory: [],

        equipped: [],

        achievements: [],

        currentStreak: 0,

        last_active: "",

        created: getLocalDateKey(),

        soundEnabled: true,

        voiceEnabled: true

    };

}


/* ============================================================
   04. PLAYER NORMALIZATION
============================================================ */

function normalizePlayer(data) {

    if (!data || typeof data !== "object") {

        return createDefaultPlayer();

    }

    const defaults = createDefaultPlayer(
        data.name || "Player"
    );

    const normalized = {

        ...defaults,

        ...data

    };

    normalized.name = String(
        normalized.name || "Player"
    );

    normalized.level = Math.max(
        1,
        Number(normalized.level) || 1
    );

    normalized.xp = Math.max(
        0,
        Number(normalized.xp) || 0
    );

    normalized.next_xp = Math.max(
        1,
        Number(normalized.next_xp) || 500
    );

    normalized.total_xp = Math.max(
        0,
        Number(normalized.total_xp) || 0
    );

    normalized.currentStreak = Math.max(
        0,
        Number(normalized.currentStreak) || 0
    );

    normalized.completed = Array.isArray(
        normalized.completed
    ) ? normalized.completed : [];

    normalized.inventory = Array.isArray(
        normalized.inventory
    ) ? normalized.inventory : [];

    normalized.equipped = Array.isArray(
        normalized.equipped
    ) ? normalized.equipped : [];

    normalized.achievements = Array.isArray(
        normalized.achievements
    ) ? normalized.achievements : [];

    const attributes = [
        "strength",
        "stamina",
        "focus",
        "discipline",
        "consistency"
    ];

    attributes.forEach(attribute => {

        normalized[attribute] = Math.max(
            0,
            Number(normalized[attribute]) || 0
        );

    });

    normalized.rank = String(
        normalized.rank || "E"
    );

    normalized.completed_date =
        normalized.completed_date || getLocalDateKey();

    normalized.last_active =
        normalized.last_active || "";

    normalized.created =
        normalized.created || getLocalDateKey();

    normalized.soundEnabled =
        normalized.soundEnabled !== false;

    normalized.voiceEnabled =
        normalized.voiceEnabled !== false;

    return normalized;

}


/* ============================================================
   05. DOM HELPERS
============================================================ */

function getElement(id) {

    return document.getElementById(id);

}


function setText(id, value) {

    const element = getElement(id);

    if (!element) return;

    element.textContent =
        value === null || value === undefined
            ? ""
            : String(value);

}


function setHTML(id, value) {

    const element = getElement(id);

    if (!element) return;

    element.innerHTML = value;

}


function setDisplay(id, display) {

    const element = getElement(id);

    if (!element) return;

    element.style.display = display;

}


function escapeHTML(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,
        character => {

            const entities = {

                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"

            };

            return entities[character];

        }
    );

}


function addClass(id, className) {

    const element = getElement(id);

    if (element) {

        element.classList.add(className);

    }

}


function removeClass(id, className) {

    const element = getElement(id);

    if (element) {

        element.classList.remove(className);

    }

}


/* ============================================================
   06. DATE SYSTEM
============================================================ */

function getLocalDateKey() {

    const now = new Date();

    const year = now.getFullYear();

    const month = String(
        now.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        now.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


function getYesterdayDateKey() {

    const yesterday = new Date();

    yesterday.setDate(
        yesterday.getDate() - 1
    );

    const year = yesterday.getFullYear();

    const month = String(
        yesterday.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        yesterday.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


function getDateDifference(dateOne, dateTwo) {

    if (!dateOne || !dateTwo) return null;

    const first = new Date(
        `${dateOne}T00:00:00`
    );

    const second = new Date(
        `${dateTwo}T00:00:00`
    );

    if (
        Number.isNaN(first.getTime()) ||
        Number.isNaN(second.getTime())
    ) {

        return null;

    }

    return Math.round(
        (second - first) / 86400000
    );

}


/* ============================================================
   07. API REQUEST ENGINE
============================================================ */

async function apiRequest(url, options = {}) {

    const settings = {

        ...options,

        method: options.method || "GET",

        headers: {

            "Content-Type": "application/json",

            ...(options.headers || {})

        }

    };

    let response;

    try {

        response = await fetch(url, settings);

    } catch (error) {

        console.error(
            "ARISE NETWORK ERROR:",
            error
        );

        throw new Error(
            "Cannot connect to ARISE server. Check Flask."
        );

    }

    let result;

    try {

        result = await response.json();

    } catch (error) {

        throw new Error(
            "Invalid server response."
        );

    }

    if (!response.ok) {

        throw new Error(
            result.error || "Server request failed."
        );

    }

    return result;

}


/* ============================================================
   08. PLAYER IDENTIFICATION
============================================================ */

function getPlayerID() {

    if (!player || !player.name) {

        return "";

    }

    return player.name.trim().toLowerCase();

}


function isPlayerLoggedIn() {

    return Boolean(
        player && player.name
    );

}


/* ============================================================
   09. NOTIFICATION SYSTEM
============================================================ */

function notify(message, type = "success") {

    const notification = getElement("notification");

    if (!notification) {

        console.log(
            `[ARISE ${type.toUpperCase()}]`,
            message
        );

        return;

    }

    notification.textContent = message;

    notification.className =
        `notification ${type} show`;

    clearTimeout(notificationTimer);

    notificationTimer = setTimeout(() => {

        notification.classList.remove("show");

    }, 3000);

    playTone(type);

}


/* ============================================================
   10. SOUND ENGINE
============================================================ */

function initializeAudio() {

    const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

    if (!AudioContextClass) {

        console.warn(
            "ARISE: Web Audio unavailable."
        );

        return;

    }

    if (!audioContext) {

        audioContext = new AudioContextClass();

    }

    if (audioContext.state === "suspended") {

        audioContext.resume().catch(error => {

            console.warn(
                "AUDIO RESUME ERROR:",
                error
            );

        });

    }

}


function playTone(type = "success") {

    if (!soundEnabled) return;

    try {

        initializeAudio();

        if (!audioContext) return;

        if (audioContext.state !== "running") return;

        const frequencies = {

            success: 650,
            error: 180,
            level: 900,
            click: 450,
            notification: 550

        };

        const oscillator =
            audioContext.createOscillator();

        const gain =
            audioContext.createGain();

        const now = audioContext.currentTime;

        oscillator.type = "sine";

        oscillator.frequency.setValueAtTime(
            frequencies[type] || 500,
            now
        );

        gain.gain.setValueAtTime(
            0.12,
            now
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            now + 0.25
        );

        oscillator.connect(gain);

        gain.connect(audioContext.destination);

        oscillator.start(now);

        oscillator.stop(now + 0.25);

    } catch (error) {

        console.warn(
            "ARISE AUDIO ERROR:",
            error
        );

    }

}


/* ============================================================
   11. ROBOTIC VOICE ENGINE
============================================================ */

function stopVoice() {

    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    speechInstance = null;

}


function getPreferredVoice() {

    if (!("speechSynthesis" in window)) {

        return null;

    }

    const voices =
        window.speechSynthesis.getVoices();

    if (!voices.length) return null;

    return (

        voices.find(voice =>
            /Microsoft David|Google UK English Male|Daniel/i.test(
                voice.name
            )
        ) ||

        voices.find(voice =>
            voice.lang.toLowerCase().startsWith("en")
        ) ||

        voices[0]

    );

}


function speak(message) {

    if (!voiceEnabled) return;

    if (!message) return;

    if (!("speechSynthesis" in window)) {

        console.warn(
            "ARISE: Speech synthesis unavailable."
        );

        return;

    }

    stopVoice();

    const utterance =
        new SpeechSynthesisUtterance(
            String(message)
        );

    speechInstance = utterance;

    utterance.rate = 0.88;

    utterance.pitch = 0.75;

    utterance.volume = 1;

    utterance.lang = "en-US";

    const preferredVoice = getPreferredVoice();

    if (preferredVoice) {

        utterance.voice = preferredVoice;

    }

    utterance.onend = () => {

        if (speechInstance === utterance) {

            speechInstance = null;

        }

    };

    utterance.onerror = event => {

        console.warn(
            "ARISE VOICE ERROR:",
            event.error
        );

        if (speechInstance === utterance) {

            speechInstance = null;

        }

    };

    window.speechSynthesis.speak(
        utterance
    );

}


function announcePlayer() {

    if (!isPlayerLoggedIn()) {

        speak(
            "Player identification required."
        );

        return;

    }

    speak(

        `Welcome back, ${player.name}. ` +

        `Current level ${player.level}. ` +

        `Your current rank is ${player.rank}.`

    );

}


/* ============================================================
   12. DATABASE INFORMATION
============================================================ */

async function loadDatabaseInfo() {

    try {

        databaseInfo = await apiRequest(
            ARISE_CONFIG.api.database
        );

        setText(
            "databaseCount",

            `${databaseInfo.registered}/${databaseInfo.maximum}`

        );

    } catch (error) {

        console.error(
            "DATABASE INFORMATION ERROR:",
            error
        );

        setText(
            "databaseCount",
            "DATABASE OFFLINE"
        );

    }

}


/* ============================================================
   13. REGISTERED PLAYER LIST
============================================================ */

async function loadPlayerList() {

    try {

        const result = await apiRequest(
            ARISE_CONFIG.api.players
        );

        registeredPlayers = Array.isArray(result)
            ? result
            : [];

        renderPlayerList();

    } catch (error) {

        console.error(
            "PLAYER LIST ERROR:",
            error
        );

        registeredPlayers = [];

        renderPlayerList();

    }

}


function renderPlayerList() {

    const container = getElement("playerList");

    if (!container) return;

    if (!registeredPlayers.length) {

        container.innerHTML = `

            <div class="empty-state">

                No registered players.

            </div>

        `;

        return;

    }

    container.innerHTML = registeredPlayers.map(
        registeredPlayer => {

            const name = String(
                registeredPlayer.name || "Player"
            );

            return `

                <div class="player-list-item">

                    <div class="player-list-avatar">

                        ${escapeHTML(
                            name.charAt(0).toUpperCase()
                        )}

                    </div>

                    <div class="player-list-info">

                        <strong>
                            ${escapeHTML(name)}
                        </strong>

                        <small>

                            LEVEL ${Number(
                                registeredPlayer.level
                            ) || 1}

                            |

                            RANK ${escapeHTML(
                                registeredPlayer.rank || "E"
                            )}

                        </small>

                    </div>

                </div>

            `;

        }

    ).join("");

}


/* ============================================================
   14. REGISTRATION
============================================================ */

async function registerPlayer() {

    const input = getElement("playerNameInput");

    const button = getElement("registerButton");

    if (!input) return;

    const name = input.value.trim();

    if (!name) {

        notify(
            "ENTER YOUR PLAYER NAME.",
            "error"
        );

        return;

    }

    if (name.length > 20) {

        notify(
            "PLAYER NAME MUST BE 20 CHARACTERS OR LESS.",
            "error"
        );

        return;

    }

    if (button) {

        button.disabled = true;

        button.textContent = "INITIALIZING...";

    }

    try {

        const result = await apiRequest(
            ARISE_CONFIG.api.register,
            {

                method: "POST",

                body: JSON.stringify({

                    name

                })

            }
        );

        player = normalizePlayer(result);

        applyPlayerSettings();

        localStorage.setItem(
            ARISE_CONFIG.storage.player,
            player.name
        );

        await loadGameData();

        await loadPlayerList();

        await loadDatabaseInfo();

        openSystem();
        startAriseMusic();

        notify(
            `WELCOME, ${player.name.toUpperCase()}.`,
            "success"
        );

        speak(
            `System initialized. Welcome, ${player.name}.`
        );

    } catch (error) {

        notify(
            error.message,
            "error"
        );

        console.error(
            "REGISTRATION ERROR:",
            error
        );

    } finally {

        if (button) {

            button.disabled = false;

            button.textContent = "INITIALIZE SYSTEM";

        }

    }

}


/* ============================================================
   15. EXISTING PLAYER LOGIN
============================================================ */

async function loginPlayer(name) {

    if (!name) return;

    try {

        const result = await apiRequest(

            ARISE_CONFIG.api.player +

            encodeURIComponent(
                name.toLowerCase()
            )

        );

        player = normalizePlayer(result);

        applyPlayerSettings();

        localStorage.setItem(
            ARISE_CONFIG.storage.player,
            player.name
        );

        await loadGameData();

        await loadDatabaseInfo();

        await loadPlayerList();

        openSystem();

        notify(
            "PLAYER DATA RESTORED.",
            "success"
        );

    } catch (error) {

        notify(
            error.message,
            "error"
        );

    }

}


/* ============================================================
   16. PLAYER SETTINGS
============================================================ */

function applyPlayerSettings() {

    if (!player) return;

    soundEnabled =
        player.soundEnabled !== false;

    voiceEnabled =
        player.voiceEnabled !== false;

    localStorage.setItem(
        ARISE_CONFIG.storage.sound,
        String(soundEnabled)
    );

    localStorage.setItem(
        ARISE_CONFIG.storage.voice,
        String(voiceEnabled)
    );

    updateSettingsInterface();

}


/* ============================================================
   17. GAME DATA LOADER
============================================================ */

async function loadGameData() {

    try {

        const results = await Promise.all([

            apiRequest(
                ARISE_CONFIG.api.missions
            ),

            apiRequest(
                ARISE_CONFIG.api.store
            )

        ]);

        missions = Array.isArray(results[0])
            ? results[0]
            : [];

        storeItems = Array.isArray(results[1])
            ? results[1]
            : [];

    } catch (error) {

        console.error(
            "GAME DATA ERROR:",
            error
        );

        missions = [];

        storeItems = [];

        notify(
            "SOME GAME DATA COULD NOT BE LOADED.",
            "error"
        );

    }

}


/* ============================================================
   18. OPEN SYSTEM
============================================================ */

function openSystem() {

    if (!player) return;

    const welcomeScreen =
        getElement("welcomeScreen");

    const system =
        document.querySelector(".system");

    if (welcomeScreen) {

        welcomeScreen.style.display = "none";

    }

    if (system) {

        system.style.display = "flex";

    }

    renderAll();

    navigateTo("dashboard");

    startClock();

    checkDailyStatus();

}


/* ============================================================
   19. DAILY PROGRESS CHECK
============================================================ */

function checkDailyStatus() {

    if (!player) return;

    const today = getLocalDateKey();

    if (player.completed_date === today) {

        return;

    }

    const previousDate = player.completed_date;

    const difference = getDateDifference(
        previousDate,
        today
    );

    player.completed = [];

    player.completed_date = today;

    if (difference !== 1) {

        player.currentStreak = 0;

    }

    scheduleSave();

    renderAll();

}


/* ============================================================
   20. SAVE SYSTEM
============================================================ */

function scheduleSave() {

    if (!player) return;

    saveVersion++;

    clearTimeout(autosaveTimer);

    autosaveTimer = setTimeout(() => {

        savePlayer();

    }, ARISE_CONFIG.autosaveDelay);

}


async function savePlayer() {

    if (!player) return;

    if (isSaving) {

        pendingSave = true;

        return;

    }

    isSaving = true;

    pendingSave = false;

    const versionAtStart = saveVersion;

    const snapshot = JSON.parse(
        JSON.stringify(player)
    );

    try {

        await apiRequest(
            ARISE_CONFIG.api.save,
            {

                method: "POST",

                body: JSON.stringify({

                    player_id: snapshot.name.trim().toLowerCase(),

                    progress: snapshot

                })

            }
        );

    } catch (error) {

        console.error(
            "SAVE ERROR:",
            error
        );

        notify(
            "PROGRESS SAVE FAILED.",
            "error"
        );

    } finally {

        isSaving = false;

        if (
            pendingSave ||
            versionAtStart !== saveVersion
        ) {

            pendingSave = false;

            savePlayer();

        }

    }

}


/* ============================================================
   21. RANK SYSTEM
============================================================ */

function calculateRank(level) {

    if (level <= 10) return "E";

    if (level <= 20) return "D";

    if (level <= 30) return "C";

    if (level <= 40) return "B";

    if (level <= 50) return "A";

    return "S";

}


/* ============================================================
   22. LEVEL SYSTEM
============================================================ */

function updateLevel() {

    if (!player) return;

    let leveledUp = false;

    while (player.xp >= player.next_xp) {

        player.xp -= player.next_xp;

        player.level++;

        player.next_xp = player.level * 500;

        leveledUp = true;

    }

    player.rank = calculateRank(
        player.level
    );

    if (leveledUp) {

        notify(
            `LEVEL UP! YOU ARE NOW LEVEL ${player.level}.`,
            "success"
        );

        playTone("level");

        speak(
            `Congratulations. Level ${player.level} achieved.`
        );

    }

}


/* ============================================================
   23. ATTRIBUTE SYSTEM
============================================================ */

function increaseAttribute(attribute, amount = 1) {

    if (!player) return;

    const allowed = [

        "strength",
        "stamina",
        "focus",
        "discipline",
        "consistency"

    ];

    if (!allowed.includes(attribute)) return;

    player[attribute] = Math.max(

        0,

        Number(player[attribute]) + amount

    );

}


/* ============================================================
   24. XP DISPLAY
============================================================ */

function renderXP() {

    if (!player) return;

    const percentage = Math.min(

        100,

        (player.xp / player.next_xp) * 100

    );

    setText("xp", player.xp);

    setText("xpRequired", player.next_xp);

    setText("profileXP", player.xp);

    setText("profilePageXP", player.xp);

    const xpBar = getElement("xpBar");

    if (xpBar) {

        xpBar.style.width =
            `${percentage}%`;

    }

}


/* ============================================================
   25. ATTRIBUTE DISPLAY
============================================================ */

function renderAttributes() {

    if (!player) return;

    const attributes = [

        {
            name: "Strength",
            key: "strength",
            icon: "⚔️"
        },

        {
            name: "Stamina",
            key: "stamina",
            icon: "⚡"
        },

        {
            name: "Focus",
            key: "focus",
            icon: "🎯"
        },

        {
            name: "Discipline",
            key: "discipline",
            icon: "🛡️"
        },

        {
            name: "Consistency",
            key: "consistency",
            icon: "🔥"
        }

    ];

    const html = attributes.map(attribute => {

        const value = Number(
            player[attribute.key]
        ) || 0;

        const percentage = Math.min(
            100,
            value
        );

        return `

            <div class="attribute-card">

                <div class="attribute-heading">

                    <span>

                        ${attribute.icon}

                        ${attribute.name}

                    </span>

                    <strong>${value}</strong>

                </div>

                <div class="attribute-progress">

                    <div

                        class="attribute-progress-fill"

                        style="width:${percentage}%">

                    </div>

                </div>

            </div>

        `;

    }).join("");

    setHTML(
        "dashboardAttributes",
        html
    );

    setHTML(
        "statusAttributes",
        html
    );

}


/* ============================================================
   26. DASHBOARD
============================================================ */

function renderDashboard() {

    if (!player) return;

    setText("dashboardName", player.name);

    setText("playerName", player.name);

    setText("level", player.level);

    setText("rank", player.rank);

    setText("rank2", player.rank);

    setText("topRank", player.rank);

    setText(
        "completedCount",
        player.completed.length
    );

    setText(
        "availableXP",
        player.total_xp
    );

    setText(
        "profileLevel",
        player.level
    );

    setText(
        "profilePageLevel",
        player.level
    );

    setText(
        "profileName",
        player.name
    );

    setText(
        "profileRank",
        player.rank
    );

    setText(
        "avatarLetter",
        player.name.charAt(0).toUpperCase()
    );

    setText(
        "profileAvatar",
        player.name.charAt(0).toUpperCase()
    );

    renderXP();

    renderAttributes();

    renderStreak();

    renderMotivation();

}


/* ============================================================
   27. STREAK SYSTEM
============================================================ */

function renderStreak() {

    if (!player) return;

    setText(
        "streakDisplay",
        player.currentStreak
    );

}


function updateStreakAfterMission() {

    if (!player) return;

    const today = getLocalDateKey();

    const yesterday = getYesterdayDateKey();

    if (player.last_active === today) {

        return;

    }

    if (player.last_active === yesterday) {

        player.currentStreak++;

    } else {

        player.currentStreak = 1;

    }

    player.last_active = today;

}


/* ============================================================
   28. MOTIVATION SYSTEM
============================================================ */

function renderMotivation() {

    if (!player) return;

    const messages = [

        "Your journey begins with one consistent step.",

        "Every completed mission builds your progress.",

        "Discipline is built through repeated actions.",

        "Small improvements create meaningful progress.",

        "Your next level is waiting.",

        "Consistency matters more than perfection.",

        "Keep learning. Keep improving. Keep moving."

    ];

    const index = Math.floor(
        Math.random() * messages.length
    );

    setText(
        "motivation",
        messages[index]
    );

}


/* ============================================================
   29. PROFILE DISPLAY
============================================================ */

function renderProfile() {

    if (!player) return;

    setText(
        "profileName",
        player.name
    );

    setText(
        "profileRank",
        player.rank
    );

    setText(
        "profileLevel",
        player.level
    );

    setText(
        "profileXP",
        player.xp
    );

    setText(
        "profileAvatar",
        player.name.charAt(0).toUpperCase()
    );

}


/* ============================================================
   30. STATUS DISPLAY
============================================================ */

function renderStatus() {

    if (!player) return;

    setText(
        "statusName",
        player.name
    );

    setText(
        "statusRank",
        player.rank
    );

    setText(
        "statusLevel",
        player.level
    );

    setText(
        "statusXP",
        player.total_xp
    );

    setText(
        "statusMissions",
        player.completed.length
    );

    setText(
        "statusStreak",
        player.currentStreak
    );

    renderAttributes();

}


/* ============================================================
   31. MISSION RENDERING
============================================================ */

function renderMissions() {

    if (!player) return;

    const container = getElement("allMissions");

    if (!container) return;

    if (!missions.length) {

        container.innerHTML = `

            <div class="empty-state">

                NO MISSIONS AVAILABLE.

            </div>

        `;

        return;

    }

    container.innerHTML = missions.map(mission => {

        const completed = player.completed.some(
            id => Number(id) === Number(mission.id)
        );

        return `

            <div class="mission-card ${completed ? "completed" : ""}">

                <div class="mission-icon">

                    ${escapeHTML(mission.icon)}

                </div>

                <div class="mission-details">

                    <h3>

                        ${escapeHTML(mission.name)}

                    </h3>

                    <p>

                        ${escapeHTML(mission.description)}

                    </p>

                    <span class="mission-xp">

                        +${Number(mission.xp) || 0} XP

                    </span>

                </div>

                <button

                    class="mission-button"

                    data-mission-id="${Number(mission.id)}"

                    ${completed ? "disabled" : ""}>

                    ${completed ? "COMPLETED" : "COMPLETE"}

                </button>

            </div>

        `;

    }).join("");

}


/* ============================================================
   32. DASHBOARD QUESTS
============================================================ */

function renderQuestGrid() {

    if (!player) return;

    const container = getElement("questGrid");

    if (!container) return;

    const limitedMissions = missions.slice(0, 4);

    container.innerHTML = limitedMissions.map(mission => {

        const completed = player.completed.some(
            id => Number(id) === Number(mission.id)
        );

        return `

            <div class="quest-card ${completed ? "completed" : ""}">

                <div class="quest-icon">

                    ${escapeHTML(mission.icon)}

                </div>

                <div class="quest-info">

                    <h4>

                        ${escapeHTML(mission.name)}

                    </h4>

                    <small>

                        ${Number(mission.xp) || 0} XP

                    </small>

                </div>

                <span>

                    ${completed ? "✓" : "○"}

                </span>

            </div>

        `;

    }).join("");

}


/* ============================================================
   33. COMPLETE MISSION
============================================================ */

async function completeMission(missionID) {

    if (!player) return;

    const mission = missions.find(
        item => Number(item.id) === Number(missionID)
    );

    if (!mission) {

        notify(
            "MISSION NOT FOUND.",
            "error"
        );

        return;

    }

    const alreadyCompleted = player.completed.some(
        id => Number(id) === Number(missionID)
    );

    if (alreadyCompleted) {

        notify(
            "MISSION ALREADY COMPLETED.",
            "error"
        );

        return;

    }

    try {

        const result = await apiRequest(
            ARISE_CONFIG.api.complete,
            {

                method: "POST",

                body: JSON.stringify({

                    player_id: getPlayerID(),

                    mission_id: Number(missionID)

                })

            }
        );

        if (!result.player) {

            throw new Error(
                "Invalid player data received."
            );

        }

        player = normalizePlayer(
            result.player
        );

        applyPlayerSettings();

        renderAll();

        notify(
            `MISSION COMPLETED: +${mission.xp} XP`,
            "success"
        );

        playTone("success");

        speak(
            `Mission completed. ${mission.xp} experience points earned.`
        );

        await refreshPlayerList();

    } catch (error) {

        notify(
            error.message,
            "error"
        );

    }

}


/* ============================================================
   34. ACHIEVEMENT DEFINITIONS
============================================================ */

const ACHIEVEMENTS = [

    {
        id: "first_mission",
        name: "First Step",
        description: "Earn your first experience points.",
        icon: "🏆"
    },

    {
        id: "level_five",
        name: "Rising Player",
        description: "Reach level 5.",
        icon: "⭐"
    },

    {
        id: "seven_day_streak",
        name: "Unbreakable",
        description: "Reach a 7-day activity streak.",
        icon: "🔥"
    },

    {
        id: "rank_a",
        name: "Elite Hunter",
        description: "Reach Rank A.",
        icon: "👑"
    },

    {
        id: "daily_master",
        name: "Daily Master",
        description: "Complete every daily mission.",
        icon: "💎"
    }

];


/* ============================================================
   35. ACHIEVEMENT CHECK
============================================================ */

function checkAchievements() {

    if (!player) return;

    if (!Array.isArray(player.achievements)) {

        player.achievements = [];

    }

    const conditions = {

        first_mission:
            player.total_xp > 0,

        level_five:
            player.level >= 5,

        seven_day_streak:
            player.currentStreak >= 7,

        rank_a:
            player.rank === "A",

        daily_master:
            missions.length > 0 &&
            missions.every(mission =>
                player.completed.some(
                    id => Number(id) === Number(mission.id)
                )
            )

    };

    Object.keys(conditions).forEach(id => {

        if (

            conditions[id] &&

            !player.achievements.includes(id)

        ) {

            player.achievements.push(id);

            const achievement = ACHIEVEMENTS.find(
                item => item.id === id
            );

            if (achievement) {

                notify(
                    `ACHIEVEMENT UNLOCKED: ${achievement.name}`,
                    "success"
                );

                speak(
                    `Achievement unlocked. ${achievement.name}.`
                );

            }

        }

    });

}


/* ============================================================
   36. ACHIEVEMENT DISPLAY
============================================================ */

function renderAchievements() {

    if (!player) return;

    const container = getElement("achievementGrid");

    if (!container) return;

    container.innerHTML = ACHIEVEMENTS.map(achievement => {

        const unlocked =
            player.achievements.includes(
                achievement.id
            );

        return `

            <div class="achievement-card ${unlocked ? "unlocked" : "locked"}">

                <div class="achievement-icon">

                    ${unlocked ? achievement.icon : "🔒"}

                </div>

                <h3>

                    ${escapeHTML(achievement.name)}

                </h3>

                <p>

                    ${escapeHTML(achievement.description)}

                </p>

                <span>

                    ${unlocked ? "UNLOCKED" : "LOCKED"}

                </span>

            </div>

        `;

    }).join("");

}


/* ============================================================
   37. INVENTORY DISPLAY
============================================================ */

function renderInventory() {

    if (!player) return;

    const container = getElement("inventoryGrid");

    if (!container) return;

    const ownedItems = storeItems.filter(item => {

        return player.inventory.some(
            id => String(id) === String(item.id)
        );

    });

    if (!ownedItems.length) {

        container.innerHTML = `

            <div class="empty-state">

                <div>🎒</div>

                <h3>INVENTORY EMPTY</h3>

                <p>Unlock items from the system store.</p>

            </div>

        `;

        return;

    }

    container.innerHTML = ownedItems.map(item => {

        const equipped = player.equipped.some(
            id => String(id) === String(item.id)
        );

        return `

            <div class="inventory-card">

                <div class="inventory-icon">

                    ${escapeHTML(item.icon)}

                </div>

                <h3>

                    ${escapeHTML(item.name)}

                </h3>

                <span class="item-rarity">

                    ${escapeHTML(item.rarity)}

                </span>

                <button

                    class="equip-button"

                    data-equip-id="${escapeHTML(item.id)}">

                    ${equipped ? "UNEQUIP" : "EQUIP"}

                </button>

            </div>

        `;

    }).join("");

}


/* ============================================================
   38. STORE DISPLAY
============================================================ */

function renderStore() {

    if (!player) return;

    const container = getElement("storeGrid");

    if (!container) return;

    if (!storeItems.length) {

        container.innerHTML = `

            <div class="empty-state">

                STORE UNAVAILABLE.

            </div>

        `;

        return;

    }

    container.innerHTML = storeItems.map(item => {

        const owned = player.inventory.some(
            id => String(id) === String(item.id)
        );

        return `

            <div class="store-card">

                <div class="store-icon">

                    ${escapeHTML(item.icon)}

                </div>

                <h3>

                    ${escapeHTML(item.name)}

                </h3>

                <p>

                    ${escapeHTML(item.description)}

                </p>

                <span class="item-rarity">

                    ${escapeHTML(item.rarity)}

                </span>

                <div class="store-price">

                    ${Number(item.price) || 0} XP

                </div>

                <button

                    class="buy-button"

                    data-buy-id="${escapeHTML(item.id)}"

                    ${owned ? "disabled" : ""}>

                    ${owned ? "OWNED" : "UNLOCK ITEM"}

                </button>

            </div>

        `;

    }).join("");

}


/* ============================================================
   39. BUY ITEM
============================================================ */

async function buyItem(itemID) {

    if (!player) return;

    try {

        const result = await apiRequest(
            ARISE_CONFIG.api.buy,
            {

                method: "POST",

                body: JSON.stringify({

                    player_id: getPlayerID(),

                    item_id: String(itemID)

                })

            }
        );

        if (!result.player) {

            throw new Error(
                "Invalid purchase response."
            );

        }

        player = normalizePlayer(
            result.player
        );

        applyPlayerSettings();

        renderAll();

        notify(
            result.message || "ITEM UNLOCKED.",
            "success"
        );

        speak(
            "New item successfully added to your inventory."
        );

    } catch (error) {

        notify(
            error.message,
            "error"
        );

    }

}


/* ============================================================
   40. EQUIP / UNEQUIP ITEM
============================================================ */

async function equipItem(itemID) {

    if (!player) return;

    try {

        const result = await apiRequest(
            ARISE_CONFIG.api.equip,
            {

                method: "POST",

                body: JSON.stringify({

                    player_id: getPlayerID(),

                    item_id: String(itemID)

                })

            }
        );

        if (!result.player) {

            throw new Error(
                "Invalid equipment response."
            );

        }

        player = normalizePlayer(
            result.player
        );

        applyPlayerSettings();

        renderAll();

        notify(
            result.message || "EQUIPMENT UPDATED.",
            "success"
        );

    } catch (error) {

        notify(
            error.message,
            "error"
        );

    }

}


/* ============================================================
   41. ANALYTICS
============================================================ */

function renderAnalytics() {

    if (!player) return;

    setText(
        "analyticsMissions",
        player.completed.length
    );

    setText(
        "analyticsXP",
        player.total_xp
    );

    setText(
        "analyticsLevel",
        player.level
    );

    setText(
        "analyticsRank",
        player.rank
    );

    setText(
        "analyticsItems",
        player.inventory.length
    );

    setText(
        "analyticsAchievements",
        player.achievements.length
    );

}


/* ============================================================
   42. REFRESH PLAYER LIST
============================================================ */

async function refreshPlayerList() {

    await loadPlayerList();

    await loadDatabaseInfo();

}


/* ============================================================
   43. RENDER ALL
============================================================ */

function renderAll() {

    if (!player) return;

    player = normalizePlayer(player);

    player.rank = calculateRank(
        player.level
    );

    checkAchievements();

    renderDashboard();

    renderProfile();

    renderStatus();

    renderMissions();

    renderQuestGrid();

    renderInventory();

    renderStore();

    renderAchievements();

    renderAnalytics();

}


/* ============================================================
   44. WORKOUT GENERATOR
============================================================ */

async function generateWorkout(type = "beginner") {

    if (!player) return;

    const validTypes = [

        "beginner",
        "intermediate",
        "recovery"

    ];

    if (!validTypes.includes(type)) {

        type = "beginner";

    }

    currentWorkout = type;

    const container = getElement(
        "workoutContent"
    );

    if (container) {

        container.innerHTML = `

            <div class="loading-state">

                GENERATING TRAINING PLAN...

            </div>

        `;

    }

    try {

        const result = await apiRequest(
            ARISE_CONFIG.api.workout,
            {

                method: "POST",

                body: JSON.stringify({

                    experience: type

                })

            }
        );

        if (!Array.isArray(result.workout)) {

            throw new Error(
                "Invalid workout data."
            );

        }

        renderWorkout(
            result.workout,
            result.note
        );

        notify(
            "TRAINING PLAN GENERATED.",
            "success"
        );

    } catch (error) {

        notify(
            error.message,
            "error"
        );

        if (container) {

            container.innerHTML = `

                <div class="empty-state">

                    TRAINING PLAN UNAVAILABLE.

                </div>

            `;

        }

    }

}


/* ============================================================
   45. WORKOUT DISPLAY
============================================================ */

function renderWorkout(workout, note = "") {

    const container = getElement(
        "workoutContent"
    );

    if (!container) return;

    container.innerHTML = `

        <div class="workout-plan">

            <div class="workout-heading">

                <h2>

                    ${escapeHTML(currentWorkout.toUpperCase())}
                    TRAINING

                </h2>

                <span>

                    ARISE TRAINING SYSTEM

                </span>

            </div>

            <div class="workout-list">

                ${workout.map((exercise, index) => `

                    <div class="workout-item">

                        <span class="workout-number">

                            ${String(index + 1).padStart(2, "0")}

                        </span>

                        <span class="workout-exercise">

                            ${escapeHTML(exercise)}

                        </span>

                    </div>

                `).join("")}

            </div>

            <div class="workout-note">

                ${escapeHTML(note)}

            </div>

        </div>

    `;

}


/* ============================================================
   46. NAVIGATION SYSTEM
============================================================ */

const PAGE_TITLES = {

    dashboard: "PLAYER DASHBOARD",

    profile: "PLAYER PROFILE",

    status: "PLAYER STATUS",

    workout: "TRAINING CENTER",

    missions: "DAILY MISSIONS",

    inventory: "PLAYER INVENTORY",

    store: "SYSTEM STORE",

    achievements: "ACHIEVEMENTS",

    analytics: "PLAYER ANALYTICS",

    settings: "SYSTEM SETTINGS"

};


function navigateTo(page) {

    if (!player) return;

    if (!PAGE_TITLES[page]) {

        console.error(
            "Invalid ARISE page:",
            page
        );

        return;

    }

    currentPage = page;

    document.querySelectorAll(".page").forEach(section => {

        section.classList.remove("active-page");

        section.style.display = "none";

    });

    const target = getElement(page);

    if (!target) {

        console.error(
            `ARISE PAGE NOT FOUND: ${page}`
        );

        return;

    }

    target.classList.add("active-page");

    target.style.display = "block";

    document.querySelectorAll("[data-page]").forEach(button => {

        const selected =
            button.dataset.page === page;

        button.classList.toggle(
            "active",
            selected
        );

    });

    setText(
        "pageTitle",
        PAGE_TITLES[page]
    );

    switch (page) {

        case "dashboard":

            renderDashboard();

            renderQuestGrid();

            break;

        case "profile":

            renderProfile();

            break;

        case "status":

            renderStatus();

            break;

        case "workout":

            break;

        case "missions":

            renderMissions();

            break;

        case "inventory":

            renderInventory();

            break;

        case "store":

            renderStore();

            break;

        case "achievements":

            renderAchievements();

            break;

        case "analytics":

            renderAnalytics();

            break;

        case "settings":

            updateSettingsInterface();

            break;

    }

    document.body.classList.remove(
        "sidebar-open"
    );

    console.log(
        `ARISE SYSTEM: ${page.toUpperCase()} OPENED`
    );

}


/* ============================================================
   47. CLOCK SYSTEM
============================================================ */

function updateClock() {

    const clock = getElement("clock");

    if (!clock) return;

    const now = new Date();

    clock.textContent = now.toLocaleTimeString(
        "en-IN",
        {

            hour: "2-digit",

            minute: "2-digit",

            second: "2-digit",

            hour12: true

        }
    );

}


function startClock() {

    clearInterval(clockTimer);

    updateClock();

    clockTimer = setInterval(
        updateClock,
        1000
    );

}


/* ============================================================
   48. SETTINGS INTERFACE
============================================================ */

function updateSettingsInterface() {

    const soundToggle = getElement(
        "soundToggle"
    );

    const voiceToggle = getElement(
        "voiceToggle"
    );

    const settingsVoiceToggle = getElement(
        "settingsVoiceToggle"
    );

    if (soundToggle) {

        soundToggle.checked = soundEnabled;

    }

    if (voiceToggle) {

        voiceToggle.checked = voiceEnabled;

    }

    if (settingsVoiceToggle) {

        settingsVoiceToggle.checked = voiceEnabled;

    }

}


/* ============================================================
   49. SOUND SETTINGS
============================================================ */

function toggleSound(value) {

    soundEnabled = Boolean(value);

    if (player) {

        player.soundEnabled = soundEnabled;

        scheduleSave();

    }

    localStorage.setItem(
        ARISE_CONFIG.storage.sound,
        String(soundEnabled)
    );

    updateSettingsInterface();

    if (soundEnabled) {

        playTone("success");

        notify(
            "SYSTEM SOUND ENABLED.",
            "success"
        );

    } else {

        notify(
            "SYSTEM SOUND DISABLED.",
            "success"
        );

    }

}


/* ============================================================
   50. VOICE SETTINGS
============================================================ */

function toggleVoice(value) {

    voiceEnabled = Boolean(value);

    if (player) {

        player.voiceEnabled = voiceEnabled;

        scheduleSave();

    }

    localStorage.setItem(
        ARISE_CONFIG.storage.voice,
        String(voiceEnabled)
    );

    if (!voiceEnabled) {

        stopVoice();

    }

    updateSettingsInterface();

    if (voiceEnabled) {

        speak(
            "System voice activated."
        );

    }

}


/* ============================================================
   51. ASSISTANT PROFILE ANNOUNCEMENT
============================================================ */

function activateAssistant() {

    if (!player) {

        speak(
            "Player identification required."
        );

        return;

    }

    const indicator = getElement(
        "assistantIndicator"
    );

    if (indicator) {

        indicator.classList.add("active");

        setTimeout(() => {

            indicator.classList.remove("active");

        }, 1500);

    }

    playTone("notification");

    announcePlayer();

}


/* ============================================================
   52. PLAYER DATA EXPORT
============================================================ */

function exportPlayerData() {

    if (!player) {

        notify(
            "NO PLAYER DATA AVAILABLE.",
            "error"
        );

        return;

    }

    const exportData = {

        application: ARISE_CONFIG.name,

        version: ARISE_CONFIG.version,

        exportedAt: new Date().toISOString(),

        player

    };

    const blob = new Blob(

        [
            JSON.stringify(
                exportData,
                null,
                4
            )
        ],

        {
            type: "application/json"
        }

    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =

        `ARISE_${player.name.replace(
            /[^a-z0-9_-]/gi,
            "_"
        )}_backup.json`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);

    notify(
        "PLAYER BACKUP EXPORTED.",
        "success"
    );

}


/* ============================================================
   53. PLAYER DATA IMPORT
============================================================ */

async function importPlayerData(file) {

    if (!file) return;

    if (!player) return;

    try {

        const content = await file.text();

        const imported = JSON.parse(content);

        const importedPlayer =
            imported.player || imported;

        if (

            !importedPlayer ||

            typeof importedPlayer !== "object" ||

            !importedPlayer.name

        ) {

            throw new Error(
                "Invalid player backup file."
            );

        }

        if (

            String(importedPlayer.name).toLowerCase() !==

            player.name.toLowerCase()

        ) {

            throw new Error(
                "Backup belongs to a different player."
            );

        }

        const restored = normalizePlayer(
            importedPlayer
        );

        restored.name = player.name;

        player = restored;

        await savePlayerImmediately();

        renderAll();

        notify(
            "PLAYER DATA IMPORTED SUCCESSFULLY.",
            "success"
        );

    } catch (error) {

        notify(
            error.message || "IMPORT FAILED.",
            "error"
        );

    }

}


/* ============================================================
   54. IMMEDIATE SAVE
============================================================ */

async function savePlayerImmediately() {

    if (!player) return;

    while (isSaving) {

        await new Promise(resolve => {

            setTimeout(resolve, 100);

        });

    }

    const snapshot = JSON.parse(
        JSON.stringify(player)
    );

    isSaving = true;

    try {

        await apiRequest(
            ARISE_CONFIG.api.save,
            {

                method: "POST",

                body: JSON.stringify({

                    player_id: snapshot.name.toLowerCase(),

                    progress: snapshot

                })

            }
        );

    } finally {

        isSaving = false;

    }

}


/* ============================================================
   55. RESET PLAYER PROGRESS
============================================================ */

async function resetPlayerProgress() {

    if (!player) return;

    const confirmed = window.confirm(

        "RESET ALL PLAYER PROGRESS?\n\n" +

        "This will reset:\n\n" +

        "- Level and XP\n" +

        "- Attributes\n" +

        "- Missions\n" +

        "- Inventory\n" +

        "- Achievements\n" +

        "- Streak\n\n" +

        "Your registered player account will remain."

    );

    if (!confirmed) return;

    const playerName = player.name;

    const createdDate = player.created;

    player = createDefaultPlayer(
        playerName
    );

    player.created = createdDate;

    applyPlayerSettings();

    try {

        await savePlayerImmediately();

        renderAll();

        notify(
            "PLAYER PROGRESS RESET.",
            "success"
        );

    } catch (error) {

        notify(
            "RESET SAVE FAILED: " + error.message,
            "error"
        );

    }

}


/* ============================================================
   56. PLAYER SWITCHING
============================================================ */

function switchPlayer() {

    const confirmed = window.confirm(

        "SWITCH PLAYER?\n\n" +

        "Your saved progress will remain in the database."

    );

    if (!confirmed) return;

    clearTimeout(autosaveTimer);

    stopVoice();

    clearInterval(clockTimer);

    pendingSave = false;

    isSaving = false;

    player = null;

    currentPage = "dashboard";

    localStorage.removeItem(
        ARISE_CONFIG.storage.player
    );

    const system = document.querySelector(
        ".system"
    );

    const welcomeScreen = getElement(
        "welcomeScreen"
    );

    if (system) {

        system.style.display = "none";

    }

    if (welcomeScreen) {

        welcomeScreen.style.display = "flex";

    }

    const input = getElement(
        "playerNameInput"
    );

    if (input) {

        input.value = "";

        input.focus();

    }

    loadPlayerList();

    loadDatabaseInfo();

    notify(
        "PLAYER SELECTION AVAILABLE.",
        "success"
    );

}


/* ============================================================
   57. NAVIGATION EVENT LISTENERS
============================================================ */

function initializeNavigation() {

    document.querySelectorAll("[data-page]").forEach(button => {

        button.addEventListener("click", () => {

            navigateTo(
                button.dataset.page
            );

        });

    });

    document.querySelectorAll("[data-go]").forEach(button => {

        button.addEventListener("click", () => {

            navigateTo(
                button.dataset.go
            );

        });

    });

}


/* ============================================================
   58. MISSION EVENT LISTENERS
============================================================ */

function initializeMissionEvents() {

    document.addEventListener("click", event => {

        const missionButton = event.target.closest(
            "[data-mission-id]"
        );

        if (!missionButton) return;

        if (missionButton.disabled) return;

        const missionID = Number(
            missionButton.dataset.missionId
        );

        if (!Number.isFinite(missionID)) return;

        completeMission(missionID);

    });

}


/* ============================================================
   59. STORE EVENT LISTENERS
============================================================ */

function initializeStoreEvents() {

    document.addEventListener("click", event => {

        const buyButton = event.target.closest(
            "[data-buy-id]"
        );

        if (buyButton) {

            buyItem(
                buyButton.dataset.buyId
            );

            return;

        }

        const equipButton = event.target.closest(
            "[data-equip-id]"
        );

        if (equipButton) {

            equipItem(
                equipButton.dataset.equipId
            );

        }

    });

}


/* ============================================================
   60. WORKOUT EVENT LISTENERS
============================================================ */

function initializeWorkoutEvents() {

    document.querySelectorAll("[data-workout]").forEach(
        button => {

            button.addEventListener("click", () => {

                const type = button.dataset.workout;

                generateWorkout(type);

                document.querySelectorAll("[data-workout]").forEach(
                    item => {

                        item.classList.toggle(
                            "active",
                            item === button
                        );

                    }
                );

            });

        }
    );

}


/* ============================================================
   61. REGISTRATION EVENT LISTENERS
============================================================ */

function initializeRegistrationEvents() {

    const button = getElement(
        "registerButton"
    );

    const input = getElement(
        "playerNameInput"
    );

    if (button) {

        button.addEventListener(
            "click",
            registerPlayer
        );

    }

    if (input) {

        input.addEventListener("keydown", event => {

            if (event.key === "Enter") {

                event.preventDefault();

                registerPlayer();

            }

        });

    }

}


/* ============================================================
   62. SETTINGS EVENT LISTENERS
============================================================ */

function initializeSettingsEvents() {

    const soundToggle = getElement(
        "soundToggle"
    );

    const voiceToggle = getElement(
        "voiceToggle"
    );

    const settingsVoiceToggle = getElement(
        "settingsVoiceToggle"
    );

    const exportButton = getElement(
        "exportPlayerButton"
    );

    const importInput = getElement(
        "importPlayerInput"
    );

    const resetButton = getElement(
        "resetButton"
    );

    const switchButton = getElement(
        "switchPlayerButton"
    );

    if (soundToggle) {

        soundToggle.addEventListener("change", event => {

            toggleSound(
                event.target.checked
            );

        });

    }

    if (voiceToggle) {

        voiceToggle.addEventListener("change", event => {

            toggleVoice(
                event.target.checked
            );

        });

    }

    if (settingsVoiceToggle) {

        settingsVoiceToggle.addEventListener("change", event => {

            toggleVoice(
                event.target.checked
            );

        });

    }

    if (exportButton) {

        exportButton.addEventListener(
            "click",
            exportPlayerData
        );

    }

    if (importInput) {

        importInput.addEventListener("change", event => {

            const file = event.target.files[0];

            if (file) {

                importPlayerData(file);

            }

            event.target.value = "";

        });

    }

    if (resetButton) {

        resetButton.addEventListener(
            "click",
            resetPlayerProgress
        );

    }

    if (switchButton) {

        switchButton.addEventListener(
            "click",
            switchPlayer
        );

    }

}


/* ============================================================
   63. ASSISTANT EVENT LISTENERS
============================================================ */

function initializeAssistantEvents() {

    const indicator = getElement(
        "assistantIndicator"
    );

    if (indicator) {

        indicator.addEventListener(
            "click",
            activateAssistant
        );

    }

    const repeatButton = getElement(
        "repeatAnnouncement"
    );

    const stopButton = getElement(
        "stopAnnouncement"
    );

    if (repeatButton) {

        repeatButton.addEventListener(
            "click",
            announcePlayer
        );

    }

    if (stopButton) {

        stopButton.addEventListener(
            "click",
            stopVoice
        );

    }

}


/* ============================================================
   64. MOBILE NAVIGATION
============================================================ */

function initializeMobileNavigation() {

    const sidebar = document.querySelector(
        ".sidebar"
    );

    if (!sidebar) return;

    const possibleButtons = [

        getElement("menuButton"),

        getElement("sidebarToggle"),

        getElement("mobileMenuButton")

    ];

    possibleButtons.forEach(button => {

        if (!button) return;

        button.addEventListener("click", () => {

            document.body.classList.toggle(
                "sidebar-open"
            );

        });

    });

    document.addEventListener("click", event => {

        if (
            !document.body.classList.contains("sidebar-open")
        ) {

            return;

        }

        if (

            sidebar.contains(event.target) ||

            possibleButtons.some(
                button =>
                    button && button.contains(event.target)
            )

        ) {

            return;

        }

        document.body.classList.remove(
            "sidebar-open"
        );

    });

}


/* ============================================================
   65. DAILY REFRESH
============================================================ */

async function refreshDailyProgressFromServer() {

    if (!player) return;

    try {

        const result = await apiRequest(

            ARISE_CONFIG.api.player +

            encodeURIComponent(
                getPlayerID()
            )

        );

        const today = getLocalDateKey();

        if (

            result.completed_date !== player.completed_date ||

            result.completed_date !== today

        ) {

            player = normalizePlayer(result);

            applyPlayerSettings();

            renderAll();

            notify(
                "DAILY PLAYER DATA SYNCHRONIZED.",
                "success"
            );

        }

    } catch (error) {

        console.warn(
            "DAILY REFRESH ERROR:",
            error
        );

    }

}


/* ============================================================
   66. KEYBOARD SHORTCUTS
============================================================ */

function initializeKeyboardShortcuts() {

    document.addEventListener("keydown", event => {

        if (

            event.target.matches(

                "input, textarea, select"

            )

        ) {

            return;

        }

        if (event.key === "Escape") {

            document.body.classList.remove(
                "sidebar-open"
            );

        }

        if (event.altKey && event.key === "1") {

            navigateTo("dashboard");

        }

        if (event.altKey && event.key === "2") {

            navigateTo("missions");

        }

        if (event.altKey && event.key === "3") {

            navigateTo("profile");

        }

    });

}


/* ============================================================
   67. APPLICATION INITIALIZATION
============================================================ */

async function initializeARISE() {

    if (isInitialized) return;

    isInitialized = true;

    console.log(
        "ARISE SYSTEM 5.0 INITIALIZING..."
    );

    /*
       Restore audio preferences.
    */

    const savedSound = localStorage.getItem(
        ARISE_CONFIG.storage.sound
    );

    const savedVoice = localStorage.getItem(
        ARISE_CONFIG.storage.voice
    );

    if (savedSound !== null) {

        soundEnabled = savedSound === "true";

    }

    if (savedVoice !== null) {

        voiceEnabled = savedVoice === "true";

    }

    /*
       Initialize event systems.
    */

    initializeNavigation();

    initializeMissionEvents();

    initializeStoreEvents();

    initializeWorkoutEvents();

    initializeRegistrationEvents();

    initializeSettingsEvents();

    initializeAssistantEvents();

    initializeMobileNavigation();

    initializeKeyboardShortcuts();

    /*
       Load server information.
    */

    await Promise.all([

        loadDatabaseInfo(),

        loadPlayerList(),

        loadGameData()

    ]);

    /*
       Registration screen stays available.
       No automatic login.
    */

    /*
       Initialize clock.
    */

    startClock();

    /*
       Daily refresh.
    */

    clearInterval(dailyRefreshTimer);

    dailyRefreshTimer = setInterval(() => {

        if (player) {

            refreshDailyProgressFromServer();

        }

    }, ARISE_CONFIG.refreshInterval);

    console.log(
        "ARISE SYSTEM 5.0 READY."
    );

}


/* ============================================================
   68. APPLICATION START
============================================================ */

document.addEventListener(
    "DOMContentLoaded",
    initializeARISE
);
// ==========================================
// ARISE SLAVA FUNK BACKGROUND MUSIC
// ==========================================

const ariseMusic = document.getElementById("ariseMusic");

function startAriseMusic() {

    if (!ariseMusic) return;

    ariseMusic.volume = 0.25;
    ariseMusic.loop = true;

    ariseMusic.play().catch(error => {
        console.log("ARISE MUSIC: Waiting for user interaction.");
    });
}

function stopAriseMusic() {

    if (!ariseMusic) return;

    ariseMusic.pause();
}

function toggleAriseMusic() {

    if (!ariseMusic) return;

    if (ariseMusic.paused) {
        startAriseMusic();
    } else {
        stopAriseMusic();
    }
}


/* ============================================================
   END OF ARISE SYSTEM 5.0
============================================================ */