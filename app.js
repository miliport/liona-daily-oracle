// app.js
const DEV_MODE = false; // 本番公開時は false にして「担当を変える」を隠す
const STORAGE_PREFIX = "trattl_oracle_v1_";

function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// 日付×生年月日を安定した数値シードに変換
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// カバラ数秘の日運数（生年月日 + 対象日の全桁加算、11/22/33は保持）
function calcDailyNumber(birthDateStr = "", targetDate = new Date()) {
  const targetDigits = formatDateKey(targetDate).replace(/\D/g, "");
  const birthDigits = String(birthDateStr).replace(/\D/g, "");
  const combined = `${birthDigits}${targetDigits}`;

  let sum = combined
    .split("")
    .map(Number)
    .filter((n) => !Number.isNaN(n))
    .reduce((acc, n) => acc + n, 0);

  while (sum > 9 && ![11, 22, 33].includes(sum)) {
    sum = String(sum)
      .split("")
      .map(Number)
      .reduce((acc, n) => acc + n, 0);
  }
  return sum || 1;
}

function getAssignmentStorageKey(birthDateStr, dateKey) {
  return `${STORAGE_PREFIX}${dateKey}_${birthDateStr || "default"}`;
}

function getOrCreateAssignment(birthDateStr, dateKey) {
  const storageKey = getAssignmentStorageKey(birthDateStr, dateKey);

  // 本番モードは当日分の担当を localStorage に固定
  if (!DEV_MODE) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.charIndex === "number") {
          return {
            charIndex: parsed.charIndex,
            variantIndex: typeof parsed.variantIndex === "number" ? parsed.variantIndex : 0
          };
        }
      }
    } catch {
      // 保存領域が使えない環境ではフォールバック
    }
  }

  const seed = hashString(`${dateKey}|${birthDateStr || "default"}`);
  const assignment = {
    charIndex: seed % CHARACTERS.length,
    variantIndex: Math.floor(seed / CHARACTERS.length) % 2
  };

  if (!DEV_MODE) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(assignment));
    } catch {
      // 無視
    }
  }
  return assignment;
}

function saveAssignment(birthDateStr, dateKey, assignment) {
  if (DEV_MODE) return;
  const storageKey = getAssignmentStorageKey(birthDateStr, dateKey);
  try {
    localStorage.setItem(storageKey, JSON.stringify(assignment));
  } catch {
    // 無視
  }
}

function makeFallbackSvg(label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">
    <rect width="100%" height="100%" fill="#3b355c"/>
    <text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle"
      fill="#f3f2f8" font-size="36" font-family="sans-serif">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildShareText(dayNumber, char, quote) {
  return `本日の数秘術：${dayNumber}\n担当：${char.fullName}\n${quote}`;
}

function updateShareLink(shareText) {
  const shareBtn = document.getElementById("x-share-btn");
  if (!shareBtn) return;
  const params = new URLSearchParams({
    text: shareText,
    url: location.href,
    hashtags: "トラットルリオナ,17番街,リオナ数秘"
  });
  shareBtn.href = `https://twitter.com/intent/tweet?${params.toString()}`;
}

function render(dayNumber, assignment) {
  const char = CHARACTERS[assignment.charIndex % CHARACTERS.length];
  const rawQuote = char.lines[dayNumber] || char.lines[1];
  const quote = Array.isArray(rawQuote)
    ? rawQuote[assignment.variantIndex % rawQuote.length]
    : rawQuote;

  const dayNumberEl = document.getElementById("day-number");
  const roleEl = document.getElementById("char-role");
  const nameEl = document.getElementById("char-name");
  const quoteEl = document.getElementById("quote-text");
  const imgEl = document.getElementById("char-image");

  if (dayNumberEl) dayNumberEl.textContent = String(dayNumber);
  if (roleEl) roleEl.textContent = `本日の担当：${char.shortName}`;
  if (nameEl) nameEl.textContent = char.fullName;
  if (quoteEl) quoteEl.textContent = quote;

  if (imgEl) {
    imgEl.alt = `${char.fullName}のアイコン`;
    imgEl.onerror = () => {
      imgEl.onerror = null;
      imgEl.src = makeFallbackSvg(char.shortName);
    };
    imgEl.src = char.image;
  }

  const shareText = buildShareText(dayNumber, char, quote);
  updateShareLink(shareText);
  return shareText;
}

window.addEventListener("DOMContentLoaded", () => {
  const birthScreen = document.getElementById("birth-screen");
  const resultCard = document.getElementById("result-card");
  const birthInput = document.getElementById("birth-date");
  const birthStatusEl = document.getElementById("birth-status");
  const calcBtn = document.getElementById("calc-btn");
  const changeBirthBtn = document.getElementById("change-birth-btn");
  const rerollBtn = document.getElementById("reroll-btn");
  const copyBtn = document.getElementById("copy-btn");
  const statusEl = document.getElementById("status-msg");

  const today = new Date();
  const dateKey = formatDateKey(today);

  let savedBirth = "";
  try {
    savedBirth = localStorage.getItem(`${STORAGE_PREFIX}birth_date`) || "";
  } catch {
    savedBirth = "";
  }

  let currentBirth = savedBirth;
  let currentDayNumber = null;
  let currentAssignment = null;
  let currentShareText = "";

  function showBirthScreen() {
    if (birthInput && currentBirth) {
      birthInput.value = currentBirth;
    }
    if (birthScreen) birthScreen.hidden = false;
    if (resultCard) resultCard.hidden = true;
  }

  function showResult(birthStr) {
    currentBirth = birthStr;
    currentDayNumber = calcDailyNumber(currentBirth, today);
    currentAssignment = getOrCreateAssignment(currentBirth, dateKey);
    currentShareText = render(currentDayNumber, currentAssignment);
    if (birthScreen) birthScreen.hidden = true;
    if (resultCard) resultCard.hidden = false;
  }

  // 最初は必ず生年月日入力画面を表示（保存済みから即結果にしたい場合は showResult(savedBirth) に変更）
  showBirthScreen();

  if (calcBtn && birthInput) {
    calcBtn.addEventListener("click", () => {
      if (!birthInput.value) {
        if (birthStatusEl) {
          birthStatusEl.textContent = "生年月日を選んでから「占う」を押してください。";
        }
        return;
      }
      if (birthStatusEl) birthStatusEl.textContent = "";
      try {
        localStorage.setItem(`${STORAGE_PREFIX}birth_date`, birthInput.value);
      } catch {
        // 無視
      }
      showResult(birthInput.value);
      if (statusEl) {
        statusEl.textContent = DEV_MODE
          ? "生年月日を反映しました（テスト中のため担当切替可）"
          : "生年月日を反映しました。";
      }
    });
  }

  if (changeBirthBtn) {
    changeBirthBtn.addEventListener("click", () => {
      if (statusEl) statusEl.textContent = "";
      showBirthScreen();
    });
  }

  if (rerollBtn) {
    rerollBtn.hidden = !DEV_MODE;
    rerollBtn.addEventListener("click", () => {
      if (!currentAssignment || currentDayNumber === null) return;
      currentAssignment = {
        charIndex: (currentAssignment.charIndex + 1) % CHARACTERS.length,
        variantIndex: (currentAssignment.variantIndex + 1) % 2
      };
      saveAssignment(currentBirth, dateKey, currentAssignment);
      currentShareText = render(currentDayNumber, currentAssignment);
      if (statusEl) statusEl.textContent = "（テスト）担当を切り替えました";
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(`${currentShareText}\n${location.href}`);
        if (statusEl) statusEl.textContent = "結果をコピーしました！";
      } catch {
        if (statusEl) statusEl.textContent = "コピーできませんでした（ブラウザ権限を確認してください）。";
      }
    });
  }
});