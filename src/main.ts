import type { ParsedPlayer, PlayerStats, PlayerCardData } from "./lib/types";
import { vtl, tracker } from "./lib/links";
import { SessionCache } from "./lib/cache";
import { RequestQueue } from "./lib/queue";

const API_BASE = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
  ? "http://localhost:3000"
  : "";
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

const statsCache = new SessionCache<PlayerStats>("player-stats", CACHE_TTL);
const queue = new RequestQueue(2000); // 2 second delay

let passcode: string | null = sessionStorage.getItem("passcode");

const messagesContainer = document.getElementById("messages")!;
const textInput = document.getElementById("text-input") as HTMLInputElement;
const sendBtn = document.getElementById("send-btn") as HTMLButtonElement;

const isLocalDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

function checkPasscode() {
  if (isLocalDev && !passcode) {
    // For local dev, use a default passcode
    passcode = "dev";
    sessionStorage.setItem("passcode", passcode);
    return true;
  }

  if (!passcode) {
    const input = prompt("Enter passcode:");
    if (!input) {
      alert("Passcode required");
      return false;
    }
    passcode = input;
    sessionStorage.setItem("passcode", passcode);
  }
  return true;
}

async function apiCall(url: string, options: RequestInit = {}) {
  const headers = {
    "Content-Type": "application/json",
    "X-Passcode": passcode!,
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    sessionStorage.removeItem("passcode");
    passcode = null;
    alert("Invalid passcode. Please refresh and try again.");
    throw new Error("Unauthorized");
  }

  if (response.status === 429) {
    const data = await response.json();
    throw new Error(JSON.stringify({ error: "rate_limit", retryAfter: data.retryAfter || 60 }));
  }

  return response;
}

function addUserMessage(content: string, imageUrl?: string) {
  const messageDiv = document.createElement("div");
  messageDiv.className = "message user";

  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";
  contentDiv.textContent = content;

  messageDiv.appendChild(contentDiv);

  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.className = "screenshot-preview";
    messageDiv.appendChild(img);
  }

  messagesContainer.appendChild(messageDiv);
  scrollToBottom();
}

function addBotMessage(cards: PlayerCardData[]): HTMLElement {
  const messageDiv = document.createElement("div");
  messageDiv.className = "message bot";

  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";

  const allyPlayers = cards.filter((c) => c.player.team === "ally");
  const enemyPlayers = cards.filter((c) => c.player.team === "enemy");

  if (allyPlayers.length > 0) {
    contentDiv.appendChild(createTeamSection("My Team", allyPlayers));
  }

  if (enemyPlayers.length > 0) {
    contentDiv.appendChild(createTeamSection("Enemy Team", enemyPlayers));
  }

  messageDiv.appendChild(contentDiv);
  messagesContainer.appendChild(messageDiv);
  scrollToBottom();

  return messageDiv;
}

function createTeamSection(
  teamName: string,
  players: PlayerCardData[]
): HTMLElement {
  const section = document.createElement("div");
  section.className = "team-section";

  const header = document.createElement("div");
  header.className = "team-header";
  header.innerHTML = `
    <span>${teamName}</span>
    <button class="open-all-btn">Open all vtl</button>
  `;

  const openAllBtn = header.querySelector(".open-all-btn") as HTMLButtonElement;
  openAllBtn.addEventListener("click", () => {
    players.forEach((card) => {
      const name = card.correctedName || card.player.name;
      window.open(vtl(name, card.player.tag), "_blank");
    });
  });

  section.appendChild(header);

  const cardsContainer = document.createElement("div");
  cardsContainer.className = "player-cards";

  players.forEach((card) => {
    cardsContainer.appendChild(createPlayerCard(card));
  });

  section.appendChild(cardsContainer);
  return section;
}

function createPlayerCard(card: PlayerCardData): HTMLElement {
  const cardDiv = document.createElement("div");
  cardDiv.className = "player-card";
  cardDiv.dataset.name = card.player.name;
  cardDiv.dataset.tag = card.player.tag;

  const name = card.correctedName || card.player.name;
  const hasWarning = card.player.ambiguousChars || card.corrected;

  cardDiv.innerHTML = `
    <div class="player-header">
      <div class="player-name editable" title="Click to edit">
        ${name}#${card.player.tag}
        ${hasWarning ? '<span class="warning-badge">⚠</span>' : ""}
      </div>
      <button class="copy-btn">Copy</button>
    </div>

    ${
      card.player.currentRank || card.player.peakRank || card.player.record
        ? `<div class="screenshot-data">
        ${card.player.currentRank ? `Current: ${card.player.currentRank}${card.player.rr !== null ? ` (${card.player.rr} RR)` : ""}<br>` : ""}
        ${card.player.peakRank ? `Peak: ${card.player.peakRank}<br>` : ""}
        ${card.player.winPct !== null ? `Season: ${card.player.winPct}% WR` : ""}
        ${card.player.record ? ` (${card.player.record})` : ""}
      </div>`
        : ""
    }

    <div class="stats-section">
      ${card.loading ? '<div class="skeleton"></div>' : ""}
      ${card.error ? `<div class="error-message">${getErrorMessage(card.error)}</div>` : ""}
      ${card.stats ? renderStats(card.stats) : ""}
    </div>

    <div class="links-section">
      <a href="${vtl(name, card.player.tag)}" target="_blank" class="link-btn">vtl</a>
      <a href="${tracker(name, card.player.tag)}" target="_blank" class="link-btn">tracker</a>
    </div>
  `;

  const copyBtn = cardDiv.querySelector(".copy-btn") as HTMLButtonElement;
  copyBtn.addEventListener("click", async () => {
    await navigator.clipboard.writeText(`${name}#${card.player.tag}`);
    copyBtn.textContent = "Copied!";
    setTimeout(() => {
      copyBtn.textContent = "Copy";
    }, 2000);
  });

  const nameEl = cardDiv.querySelector(".player-name") as HTMLElement;
  nameEl.addEventListener("click", () => {
    const newName = prompt("Enter corrected name:", name);
    if (newName && newName !== name) {
      card.correctedName = newName;
      card.corrected = true;
      updatePlayerCard(cardDiv, card);
      fetchStatsForPlayer(card, cardDiv);
    }
  });

  return cardDiv;
}

function renderStats(stats: PlayerStats): string {
  return `
    <div class="stats-grid">
      <div class="stat-item">
        <span class="stat-label">KD</span>
        <span class="stat-value">${stats.kd}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">KDA</span>
        <span class="stat-value">${stats.kda}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">HS%</span>
        <span class="stat-value">${stats.hsPct}%</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">ADR</span>
        <span class="stat-value">${stats.adr}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">ACS</span>
        <span class="stat-value">${stats.acs}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">W-L</span>
        <span class="stat-value">${stats.wins}-${stats.losses}${stats.draws > 0 ? `-${stats.draws}` : ""}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">Last ${stats.matches}</span>
        <span class="stat-value">${stats.streak}</span>
      </div>
    </div>
    ${
      stats.topAgents.length > 0
        ? `<div class="agents-list">Top agents: ${stats.topAgents.map((a) => `${a.agent} (${a.games})`).join(", ")}</div>`
        : ""
    }
  `;
}

function getErrorMessage(error: string): string {
  switch (error) {
    case "not_found":
      return "Not found — check name";
    case "no_data":
      return "No recent comp data (private/new)";
    case "fetch_error":
      return "Failed to fetch stats";
    default:
      return "Error loading stats";
  }
}

function updatePlayerCard(cardDiv: HTMLElement, card: PlayerCardData) {
  const name = card.correctedName || card.player.name;
  const hasWarning = card.player.ambiguousChars || card.corrected;

  const nameEl = cardDiv.querySelector(".player-name") as HTMLElement;
  nameEl.innerHTML = `
    ${name}#${card.player.tag}
    ${hasWarning ? '<span class="warning-badge">⚠</span>' : ""}
  `;

  const statsSection = cardDiv.querySelector(".stats-section") as HTMLElement;
  statsSection.innerHTML = "";

  if (card.loading) {
    statsSection.innerHTML = '<div class="skeleton"></div>';
  }

  if (card.error) {
    statsSection.innerHTML = `<div class="error-message">${getErrorMessage(card.error)}</div>`;
  }

  if (card.stats) {
    statsSection.innerHTML = renderStats(card.stats);
  }

  const links = cardDiv.querySelectorAll(".link-btn");
  links[0].setAttribute("href", vtl(name, card.player.tag));
  links[1].setAttribute("href", tracker(name, card.player.tag));
}

async function fetchStatsForPlayer(
  card: PlayerCardData,
  cardDiv: HTMLElement
) {
  card.loading = true;
  card.error = null;
  card.stats = null;
  updatePlayerCard(cardDiv, card);

  const name = card.correctedName || card.player.name;
  const cacheKey = `${name.toLowerCase()}#${card.player.tag.toLowerCase()}`;

  const cached = statsCache.get(cacheKey);
  if (cached) {
    card.stats = cached;
    card.loading = false;
    updatePlayerCard(cardDiv, card);
    return;
  }

  try {
    await queue.enqueue(async () => {
      const response = await apiCall(`${API_BASE}/api/player`, {
        method: "POST",
        body: JSON.stringify({
          name,
          tag: card.player.tag,
          ambiguousChars: card.player.ambiguousChars,
        }),
      });

      const data = await response.json();

      if (data.error) {
        card.error = data.error;
        card.loading = false;
      } else {
        if (data.correctedName) {
          card.correctedName = data.correctedName;
          card.corrected = true;
        }

        card.stats = data.stats;
        card.loading = false;

        if (card.stats) {
          statsCache.set(cacheKey, card.stats);
        }
      }

      updatePlayerCard(cardDiv, card);
    });
  } catch (err: any) {
    if (err.message && err.message.includes("rate_limit")) {
      const errorData = JSON.parse(err.message);
      const retryAfter = errorData.retryAfter || 60;

      await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));

      return fetchStatsForPlayer(card, cardDiv);
    }

    card.error = "fetch_error";
    card.loading = false;
    updatePlayerCard(cardDiv, card);
  }
}

async function handleScreenshot(imageData: string) {
  if (!checkPasscode()) return;

  addUserMessage("Analyzing screenshot...", imageData);

  try {
    const response = await apiCall(`${API_BASE}/api/parse`, {
      method: "POST",
      body: JSON.stringify({ image: imageData }),
    });

    if (!response.ok) {
      throw new Error("Failed to parse screenshot");
    }

    const data = await response.json();
    const players: ParsedPlayer[] = data.players;

    const cards: PlayerCardData[] = players.map((player) => ({
      player,
      stats: null,
      error: null,
      loading: true,
    }));

    const messageDiv = addBotMessage(cards);

    for (const card of cards) {
      const cardDiv = messageDiv.querySelector(
        `.player-card[data-name="${card.player.name}"][data-tag="${card.player.tag}"]`
      ) as HTMLElement;

      if (cardDiv) {
        fetchStatsForPlayer(card, cardDiv);
      }
    }
  } catch (err) {
    console.error("Error:", err);
    alert("Failed to process screenshot");
  }
}

async function handleTextInput(text: string) {
  if (!checkPasscode()) return;

  const match = text.match(/^(.+)#([a-zA-Z0-9]+)$/);
  if (!match) {
    alert("Invalid format. Use: name#tag");
    return;
  }

  const [, name, tag] = match;

  addUserMessage(`Looking up ${name}#${tag}`);

  const player: ParsedPlayer = {
    name: name.trim(),
    tag: tag.trim(),
    team: "ally",
    isSelf: false,
    currentRank: null,
    rr: null,
    peakRank: null,
    winPct: null,
    record: null,
    ambiguousChars: "",
  };

  const card: PlayerCardData = {
    player,
    stats: null,
    error: null,
    loading: true,
  };

  const messageDiv = addBotMessage([card]);
  const cardDiv = messageDiv.querySelector(".player-card") as HTMLElement;

  fetchStatsForPlayer(card, cardDiv);
}

function scrollToBottom() {
  const container = document.getElementById("chat-container")!;
  container.scrollTop = container.scrollHeight;
}

textInput.addEventListener("paste", async (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;

  for (const item of items) {
    if (item.type.startsWith("image/")) {
      e.preventDefault();
      const file = item.getAsFile();
      if (file) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          const imageData = event.target?.result as string;
          await handleScreenshot(imageData);
        };
        reader.readAsDataURL(file);
      }
      return;
    }
  }
});

document.addEventListener("paste", async (e) => {
  if (document.activeElement === textInput) return;

  const items = e.clipboardData?.items;
  if (!items) return;

  for (const item of items) {
    if (item.type.startsWith("image/")) {
      e.preventDefault();
      const file = item.getAsFile();
      if (file) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          const imageData = event.target?.result as string;
          await handleScreenshot(imageData);
        };
        reader.readAsDataURL(file);
      }
      return;
    }
  }
});

document.body.addEventListener("dragover", (e) => {
  e.preventDefault();
});

document.body.addEventListener("drop", async (e) => {
  e.preventDefault();

  const files = e.dataTransfer?.files;
  if (!files || files.length === 0) return;

  const file = files[0];
  if (file.type.startsWith("image/")) {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const imageData = event.target?.result as string;
      await handleScreenshot(imageData);
    };
    reader.readAsDataURL(file);
  }
});

sendBtn.addEventListener("click", async () => {
  const text = textInput.value.trim();
  if (!text) return;

  textInput.value = "";
  await handleTextInput(text);
});

textInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    sendBtn.click();
  }
});

checkPasscode();
