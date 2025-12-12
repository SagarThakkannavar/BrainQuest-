// ---- Config ----
const TOTAL_ROUNDS = 10;
const TIMER_SECONDS = 15; // as chosen (balanced)
const STORAGE_KEY = "la_best_scores_v1";
const HISTORY_KEY = "la_history_v1";
const PROFILE_KEY = "la_profile_v1";

// ---- State ----
let currentStandard = 0;
let score = 0;
let roundIndex = 0;
let currentQuestion = null;
let timerInterval = null;
let timeLeft = TIMER_SECONDS;
let isPaused = false;

// ---- DOM ----
const gameContainer = document.getElementById("game-container");
const scoreDisplay = document.getElementById("score-display");
const qProgress = document.getElementById("q-progress");
const progressBar = document.getElementById("progress-bar");
const timerEl = document.getElementById("timer");
const nextButton = document.getElementById("next-button");
const resetButton = document.getElementById("reset-button");
const roundsDisplay = document.getElementById("rounds-display");
const startScroll = document.getElementById("start-scroll");

// Leaderboard elements
const lbEls = [null, document.getElementById("lb-1"), document.getElementById("lb-2"), document.getElementById("lb-3"), document.getElementById("lb-4")];
const bestEls = [null, document.getElementById("best-1"), document.getElementById("best-2"), document.getElementById("best-3"), document.getElementById("best-4")];

const historyEl = document.getElementById("history");
const clearHistoryBtn = document.getElementById("clear-history");

// Profile modal elements
const profileBtn = document.getElementById("profile-btn");
const profileModal = document.getElementById("profile-modal");
const profileNameInput = document.getElementById("profile-name");
const avatarChoices = document.getElementById("avatar-choices");
const avatarDisplay = document.getElementById("avatar-display");
const profileSave = document.getElementById("profile-save");
const profileCancel = document.getElementById("profile-cancel");
const avatarList = ["🧠","🚀","🦉","🐶","🐱","🎯","⭐","🌟","🎒","📚","🧩","⚡"];

// theme toggle
const themeToggle = document.getElementById("theme-toggle");
const htmlEl = document.documentElement;
const themeIconPath = document.getElementById("theme-path");

// --- Game Data (kept from original with some improvements) ---
const alphabetEmojis = {
  A: "🍎", B: "🏀", C: "🐈", D: "🐶", E: "🥚", F: "🐟", G: "🍇", H: "🏠",
  I: "🧊", J: "🫙", K: "🔑", L: "🦁", M: "🌙", N: "🍜", O: "🍊", P: "🐷",
  Q: "👑", R: "🐇", S: "☀️", T: "🌳", U: "☂️", V: "🎻", W: "🌊", X: "❌",
  Y: "ヨーヨー", Z: "🦓"
};

const wordList = [
  { word: "elephant", scramble: "elhpante" },
  { word: "tomorrow", scramble: "tomorwro" },
  { word: "science", scramble: "sceince" },
  { word: "bicycle", scramble: "bicyle" },
  { word: "beautiful", scramble: "beautifull" },
];

// ---- Utilities ----
function getRandomInt(min,max){ return Math.floor(Math.random()*(max-min+1))+min; }
function shuffle(arr){ for(let i=arr.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]];} return arr; }

// ---- Persistence (leaderboard & history) ----
function loadBestScores(){
  const raw = localStorage.getItem(STORAGE_KEY);
  if(!raw) return {1:0,2:0,3:0,4:0};
  try{ return JSON.parse(raw); } catch(e){ return {1:0,2:0,3:0,4:0}; }
}
function saveBestScores(obj){ localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); updateLeaderboardUI(); }
function pushHistory(entry){
  const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  raw.unshift(entry);
  if(raw.length>30) raw.pop();
  localStorage.setItem(HISTORY_KEY, JSON.stringify(raw));
  updateHistoryUI();
}
function clearHistory(){ localStorage.removeItem(HISTORY_KEY); updateHistoryUI(); }

function updateLeaderboardUI(){
  const best = loadBestScores();
  for(let i=1;i<=4;i++){
    lbEls[i].textContent = best[i] ? `${best[i]} / ${TOTAL_ROUNDS}` : "—";
    bestEls[i].textContent = best[i] ? `Best: ${best[i]}/${TOTAL_ROUNDS}` : "Best: —";
  }
}

function updateHistoryUI(){
  const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  historyEl.innerHTML = "";
  if(!raw.length){
    historyEl.innerHTML = `<div class="text-gray-400">No sessions yet. Play to populate history.</div>`;
    return;
  }
  raw.forEach(h=>{
    const d = new Date(h.ts).toLocaleString();
    const node = document.createElement("div");
    node.className = "py-2 border-b border-gray-100";
    node.innerHTML = `<div class="flex justify-between items-center"><div class="text-sm">${h.title}</div><div class="text-sm font-semibold text-indigo-700">${h.score}/${h.rounds}</div></div><div class="text-xs text-gray-500 mt-1">${d}</div>`;
    historyEl.appendChild(node);
  });
}

// ---- Profile (simple) ----
function loadProfile(){
  const raw = localStorage.getItem(PROFILE_KEY);
  if(!raw) return {name:"", avatar:"🧠"};
  try{ return JSON.parse(raw); } catch { return {name:"", avatar:"🧠"}; }
}
function saveProfile(p){ localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); applyProfile(); }
function applyProfile(){
  const p = loadProfile();
  const nameInitial = p.name ? p.name.charAt(0).toUpperCase() : "U";
  profileBtn.textContent = nameInitial;
  profileNameInput.value = p.name || "";
}

// ---- Timer ----
function startTimer(){
  clearInterval(timerInterval);
  timeLeft = TIMER_SECONDS;
  updateTimerUI();
  timerInterval = setInterval(()=>{
    if(isPaused) return;
    timeLeft--;
    updateTimerUI();
    if(timeLeft<=0){
      clearInterval(timerInterval);
      // mark as incorrect and reveal
      revealTimeout();
    }
  },1000);
}
function stopTimer(){ clearInterval(timerInterval); }
function updateTimerUI(){
  const mm = String(Math.floor(timeLeft/60)).padStart(2,"0");
  const ss = String(timeLeft%60).padStart(2,"0");
  timerEl.textContent = `${mm}:${ss}`;
  // update progress width
  const pct = ((TOTAL_ROUNDS ? roundIndex/TOTAL_ROUNDS : 0) * 100);
  // time portion for small subtle change
  const timePct = (timeLeft / TIMER_SECONDS) * 100;
  // show small animated width -- combine question progress and timer
  const wPct = Math.max(6, timePct * 0.8);
  progressBar.style.width = `${wPct}%`;
}

// reveal timeout behaviour
function revealTimeout(){
  // disable existing option buttons and show correct
  const btns = gameContainer.querySelectorAll(".option-button");
  btns.forEach(b=>{
    b.disabled = true;
    if(b.dataset.answer === String(currentQuestion.correctAnswer)){
      b.classList.remove("bg-gray-100"); b.classList.add("bg-green-500","text-white","font-bold");
    } else {
      if(!b.classList.contains("bg-green-500")) b.classList.add("bg-red-500","text-white");
    }
  });
  // feedback
  const fb = document.createElement("div");
  fb.className = "mt-4 text-center text-sm font-semibold text-red-500";
  fb.textContent = `Time's up! Correct: ${currentQuestion.correctAnswer}`;
  gameContainer.appendChild(fb);
  nextButton.classList.remove("hidden"); nextButton.disabled = false;
  stopTimer();
}

// ---- Core: start / next / check / results ----
function startGame(standard){
  if(!standard) return;
  currentStandard = Number(standard);
  score = 0;
  roundIndex = 0;
  currentQuestion = null;
  updateScoreUI();
  roundsDisplay.textContent = `${TOTAL_ROUNDS}`;
  nextButton.textContent = "Start →";
  nextButton.disabled = false;
  nextButton.classList.remove("hidden");
  renderReadyCard(standard);
  startTimer(); // start countdown but will only apply when question shown
}

function renderReadyCard(standard){
  gameContainer.innerHTML = `
    <div class="text-center w-full py-8">
      <h3 class="text-2xl font-bold text-indigo-700 mb-2">Standard ${standard} Ready</h3>
      <p class="text-gray-500 mb-4">${getStandardInfo(standard)}</p>
      <p class="text-sm text-gray-400">You'll answer ${TOTAL_ROUNDS} questions. Good luck!</p>
    </div>
  `;
  updateProgressUI();
}

function nextQuestion(){
  // start new round
  if(roundIndex >= TOTAL_ROUNDS){
    showResults();
    return;
  }
  roundIndex++;
  updateProgressUI();
  nextButton.classList.add("hidden"); nextButton.disabled = true;

  // generate new question
  switch(currentStandard){
    case 1: renderStd1(); break;
    case 2: renderStd2(); break;
    case 3: renderStd3(); break;
    case 4: renderStd4(); break;
    default:
      gameContainer.innerHTML = `<p class="text-red-500">Select a standard first.</p>`;
      return;
  }

  // reset timer for each question
  startTimer();
}

function getStandardInfo(s){
  return {
    1: "Fill the missing letter in a short alphabet sequence.",
    2: "Pick the image (emoji) that matches the letter.",
    3: "Quick multiplication practice (2–12).",
    4: "Two-digit math or find correctly spelled word."
  }[s];
}

function updateProgressUI(){
  qProgress.textContent = `${roundIndex} / ${TOTAL_ROUNDS}`;
  scoreDisplay.textContent = String(score);
  roundsDisplay.textContent = `${TOTAL_ROUNDS}`;
  // progress bar shows overall rounds too (combine)
  const pct = (roundIndex / TOTAL_ROUNDS) * 100;
  progressBar.style.width = `${Math.max(4,pct)}%`;
}

function updateScoreUI(){ scoreDisplay.textContent = String(score); }

// checkAnswer handler
function checkAnswer(selected){
  if(!currentQuestion) return;
  // prevent double click by disabling buttons
  const btns = gameContainer.querySelectorAll(".option-button");
  btns.forEach(b=>b.disabled=true);
  const isCorrect = String(selected) === String(currentQuestion.correctAnswer);
  if(isCorrect){ score++; updateScoreUI(); }
  // reveal correct button style
  btns.forEach(b=>{
    if(b.dataset.answer === String(currentQuestion.correctAnswer)){
      b.classList.remove("bg-gray-100"); b.classList.add("bg-green-500","text-white","font-bold");
    } else if(b.dataset.answer === String(selected)){
      b.classList.remove("bg-gray-100"); b.classList.add(isCorrect ? "bg-green-500" : "bg-red-500","text-white");
    } else {
      b.classList.add("opacity-80");
    }
  });
  // feedback text
  const fb = document.createElement("div");
  fb.className = "mt-4 text-center text-sm font-semibold";
  fb.textContent = isCorrect ? "✅ Correct!" : `❌ Incorrect — ${currentQuestion.correctAnswer}`;
  fb.style.color = isCorrect ? "var(--teal)" : "#ef4444";
  gameContainer.appendChild(fb);

  stopTimer(); // stop time when answered
  nextButton.classList.remove("hidden"); nextButton.disabled = false;

  // if last round show results on next
  if(roundIndex >= TOTAL_ROUNDS){
    nextButton.textContent = "See Results →";
  } else {
    nextButton.textContent = "Next →";
  }
}

// showResults
function showResults(){
  const message = `You scored ${score} / ${TOTAL_ROUNDS}`;
  gameContainer.innerHTML = `
    <div class="text-center py-8">
      <h3 class="text-3xl font-extrabold text-indigo-700 mb-2">Challenge Complete</h3>
      <p class="text-gray-600 mb-4">${message}</p>
      <div class="flex items-center justify-center gap-3">
        <button id="play-again" class="bg-indigo-600 text-white px-4 py-2 rounded-lg">Play Again</button>
        <button id="levels-btn" class="bg-white border border-gray-200 px-4 py-2 rounded-lg">Choose Level</button>
      </div>
    </div>
  `;

  nextButton.classList.add("hidden");
  // save best score
  const best = loadBestScores();
  if(score > (best[currentStandard] || 0)){
    best[currentStandard] = score;
    saveBestScores(best);
    // confetti
    try {
      confetti({
        particleCount: 120,
        spread: 70,
        origin: { y: 0.2 }
      });
    } catch(e){ /* ignore if confetti lib missing */ }
  }
  // push to history
  pushHistory({ title:`Std ${currentStandard} session`, score, rounds: TOTAL_ROUNDS, ts: Date.now() });

  // buttons
  document.getElementById("play-again").addEventListener("click", ()=>{
    startGame(currentStandard);
  });
  document.getElementById("levels-btn").addEventListener("click", ()=>{
    // simply scroll to levels
    document.getElementById("levels").scrollIntoView({behavior:"smooth"});
  });
  stopTimer();
  updateLeaderboardUI();
}

// ---- Generators for each standard (refactored from original) ----
function renderStd1(){
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const startIndex = getRandomInt(0, alphabet.length - 5); // 4-letter window
  const sequence = alphabet.substring(startIndex, startIndex + 4).split("");
  const blankIndex = getRandomInt(1,2); // hide 2nd or 3rd
  const correctAnswer = sequence[blankIndex];
  const displaySequence = [...sequence]; displaySequence[blankIndex] = "___";

  // options
  const options = new Set([correctAnswer]);
  while(options.size < 4){
    const wrong = alphabet[getRandomInt(0, alphabet.length-1)];
    options.add(wrong);
  }
  const opts = shuffle([...options]);

  currentQuestion = { correctAnswer };

  const optionsHTML = opts.map(o=>`
    <button class="option-button w-full p-3 text-2xl bg-gray-100 rounded-lg border border-gray-200 hover:shadow-sm" data-answer="${o}" onclick="checkAnswer('${o}')">${o}</button>
  `).join("");

  gameContainer.innerHTML = `
    <div class="text-center w-full">
      <p class="text-2xl font-bold mb-4">Question ${roundIndex}: Fill the missing letter</p>
      <div class="mb-6 text-4xl font-extrabold text-indigo-700 p-6 bg-gray-50 rounded-xl">${displaySequence.join(" ")}</div>
      <div class="grid grid-cols-2 gap-3 max-w-md mx-auto">${optionsHTML}</div>
    </div>
  `;
}

function renderStd2(){
  const keys = Object.keys(alphabetEmojis);
  const correctKey = keys[getRandomInt(0, keys.length-1)];
  const correctEmoji = alphabetEmojis[correctKey];
  let options = new Set([correctEmoji]);
  while(options.size < 4){
    const r = alphabetEmojis[keys[getRandomInt(0, keys.length-1)]];
    options.add(r);
  }
  const opts = shuffle([...options]);
  currentQuestion = { correctAnswer: correctEmoji };

  const optionsHTML = opts.map(o=>`
    <button class="option-button w-full p-3 h-20 text-4xl bg-gray-100 rounded-lg border border-gray-200 hover:shadow-sm" data-answer="${o}" onclick="checkAnswer('${o}')">${o}</button>
  `).join("");

  gameContainer.innerHTML = `
    <div class="text-center w-full">
      <p class="text-2xl font-bold mb-4">Question ${roundIndex}: Which image starts with the letter <span class="text-indigo-700 text-3xl">${correctKey}</span>?</p>
      <div class="grid grid-cols-2 gap-3 max-w-lg mx-auto">${optionsHTML}</div>
    </div>
  `;
}

function renderStd3(){
  const n1 = getRandomInt(2,12), n2 = getRandomInt(2,12);
  const correct = n1 * n2;
  const options = new Set([correct]);
  while(options.size < 4){
    const wrong = correct + (getRandomInt(-3,3) || 1);
    if(wrong>0) options.add(wrong);
  }
  const opts = shuffle([...options]);
  currentQuestion = { correctAnswer: correct };

  const optionsHTML = opts.map(o=>`<button class="option-button w-full p-3 text-2xl bg-gray-100 rounded-lg border border-gray-200" data-answer="${o}" onclick="checkAnswer('${o}')">${o}</button>`).join("");

  gameContainer.innerHTML = `
    <div class="text-center w-full">
      <p class="text-2xl font-bold mb-4">Question ${roundIndex}: Solve</p>
      <div class="text-5xl font-extrabold text-indigo-700 mb-6 p-6 bg-gray-50 rounded-xl inline-block">${n1} × ${n2} = ?</div>
      <div class="grid grid-cols-2 gap-3 max-w-md mx-auto">${optionsHTML}</div>
    </div>
  `;
}

function renderStd4(){
  const challengeType = Math.random() < 0.5 ? "word" : "math";
  if(challengeType === "word"){
    const wd = wordList[getRandomInt(0,wordList.length-1)];
    const correctWord = wd.word;
    let options = [correctWord, wd.scramble];
    while(options.length < 4){
      let temp = correctWord;
      if(getRandomInt(0,1) === 0) temp = correctWord.slice(0,3) + correctWord[3] + correctWord.slice(3);
      else temp = correctWord.slice(0,3) + correctWord.slice(4);
      if(!options.includes(temp)) options.push(temp);
    }
    const opts = shuffle(options);
    currentQuestion = { correctAnswer: correctWord };

    const optionsHTML = opts.map(o=>`<button class="option-button w-full p-3 text-lg bg-gray-100 rounded-lg border border-gray-200" data-answer="${o}" onclick="checkAnswer('${o}')">${o}</button>`).join("");

    gameContainer.innerHTML = `
      <div class="text-center w-full">
        <p class="text-2xl font-bold mb-4">Question ${roundIndex}: Find the correctly spelled word</p>
        <div class="grid grid-cols-2 gap-3 max-w-md mx-auto">${optionsHTML}</div>
      </div>
    `;
  } else {
    const op = Math.random() < 0.33 ? "+" : Math.random() < 0.66 ? "×" : "−";
    let a = getRandomInt(10,99), b = getRandomInt(10,99);
    if(op === "−"){ if(a<b) [a,b]=[b,a]; }
    let correct;
    if(op === "+") correct = a + b;
    else if(op === "−") correct = a - b;
    else correct = a * b;
    const options = new Set([correct]);
    while(options.size < 4){
      const deviation = getRandomInt(1,10) * (Math.random()<0.5?1:-1);
      const wrong = correct + deviation;
      if(wrong>0) options.add(wrong);
    }
    const opts = shuffle([...options]);
    currentQuestion = { correctAnswer: correct };

    const optionsHTML = opts.map(o=>`<button class="option-button w-full p-3 text-2xl bg-gray-100 rounded-lg border border-gray-200" data-answer="${o}" onclick="checkAnswer('${o}')">${o}</button>`).join("");

    gameContainer.innerHTML = `
      <div class="text-center w-full">
        <p class="text-2xl font-bold mb-4">Question ${roundIndex}: Solve</p>
        <div class="text-4xl font-extrabold text-indigo-700 mb-6 p-6 bg-gray-50 rounded-xl inline-block">${a} ${op} ${b} = ?</div>
        <div class="grid grid-cols-2 gap-3 max-w-md mx-auto">${optionsHTML}</div>
      </div>
    `;
  }
}

// ---- UI wiring & events ----
window.startGame = startGame;
window.nextQuestion = nextQuestion;
window.checkAnswer = checkAnswer;

document.querySelectorAll(".level-btn").forEach(btn=>{
  btn.addEventListener("click", ()=> {
    const s = btn.dataset.standard;
    // remove active class and reset styles from all buttons
    document.querySelectorAll(".level-btn").forEach(b => {
      b.classList.remove("active", "bg-indigo-600", "text-white");
      b.classList.add("bg-white", "text-gray-900");
    });
    // add active class and styles to clicked button
    btn.classList.add("active");
    btn.classList.remove("bg-white", "text-gray-900");
    btn.classList.add("bg-indigo-600", "text-white");
    startGame(s);
    // scroll to game
    document.getElementById("game-card").scrollIntoView({behavior:"smooth"});
  });
});

nextButton.addEventListener("click", ()=>{
  if(roundIndex === 0){
    // start first question
    nextQuestion();
  } else {
    nextQuestion();
  }
});

resetButton.addEventListener("click", ()=>{
  score = 0; roundIndex = 0; currentQuestion = null; updateProgressUI();
  gameContainer.innerHTML = `<p class="text-gray-500">Select a standard to begin.</p>`;
  stopTimer();
});

startScroll.addEventListener("click", ()=> {
  document.getElementById("levels").scrollIntoView({behavior:"smooth"});
});

// profile modal
profileBtn.addEventListener("click", ()=>{
  profileModal.classList.remove("hidden"); profileModal.classList.add("flex");
  // populate avatars
  avatarChoices.innerHTML = "";
  avatarList.forEach(a=>{
    const b = document.createElement("button");
    b.className = "p-2 rounded-lg hover:bg-gray-100";
    b.textContent = a;
    b.addEventListener("click", ()=> {
      profileNameInput.dataset.selectedAvatar = a;
      // highlight selection visually
      avatarChoices.querySelectorAll("button").forEach(x=>x.classList.remove("ring","ring-indigo-300"));
      b.classList.add("ring","ring-indigo-300");
    });
    avatarChoices.appendChild(b);
  });
  // set previous selected
  const p = loadProfile();
  profileNameInput.value = p.name || "";
  profileNameInput.dataset.selectedAvatar = p.avatar || avatarList[0];
});

// profile save/cancel
profileCancel.addEventListener("click", ()=> {
  profileModal.classList.add("hidden"); profileModal.classList.remove("flex");
});
profileSave.addEventListener("click", ()=>{
  const profile = { name: profileNameInput.value || "", avatar: profileNameInput.dataset.selectedAvatar || "🧠" };
  saveProfile(profile);
  profileModal.classList.add("hidden"); profileModal.classList.remove("flex");
});

// apply profile on load
applyProfile();

// theme toggle (light/dark simple)
function setDarkMode(on){
  if(on) {
    htmlEl.classList.add("dark");
    document.getElementById("theme-icon").classList.remove("text-indigo-600");
    document.getElementById("theme-icon").classList.add("text-yellow-500");
  } else {
    htmlEl.classList.remove("dark");
    document.getElementById("theme-icon").classList.remove("text-yellow-500");
    document.getElementById("theme-icon").classList.add("text-indigo-600");
  }
  localStorage.setItem("la_theme_dark",""+!!on);
}
themeToggle.addEventListener("click", ()=>{
  const isDark = htmlEl.classList.contains("dark");
  setDarkMode(!isDark);
});
const themeSaved = localStorage.getItem("la_theme_dark")==="true";
setDarkMode(themeSaved);

// load leaderboard & history on ready
updateLeaderboardUI();
updateHistoryUI();

if(clearHistoryBtn) {
  clearHistoryBtn.addEventListener("click", ()=>{
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(STORAGE_KEY);
    historyEl.innerHTML = `<div class="text-gray-400">History and scores cleared successfully.</div>`;
    updateLeaderboardUI();
  });
}

// on load set default hint for best scores
(function initBestHints(){
  const best = loadBestScores();
  for(let i=1;i<=4;i++){
    bestEls[i].textContent = best[i] ? `Best: ${best[i]}/${TOTAL_ROUNDS}` : "Best: —";
  }
})();

// ensure UI updates in case user navigates away and returns
window.addEventListener("beforeunload", ()=>{ stopTimer(); });
