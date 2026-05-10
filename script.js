const board = document.querySelector("#board");
const boardWrap = document.querySelector("#boardWrap");
const cells = Array.from(document.querySelectorAll(".cell"));
const statusText = document.querySelector("#status");
const restartButton = document.querySelector("#restart");
const twoPlayerModeButton = document.querySelector("#twoPlayerMode");
const aiModeButton = document.querySelector("#aiMode");
const xScore = document.querySelector("#xScore");
const oScore = document.querySelector("#oScore");
const drawScore = document.querySelector("#drawScore");

const humanPlayer = "X";
const aiPlayer = "O";
const winningLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

let audioContext;
let currentPlayer = "X";
let gameMode = "pvp";
let gameState = Array(9).fill("");
let gameActive = true;
let aiThinking = false;
let scores = {
  X: 0,
  O: 0,
  draw: 0,
};

function ensureAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }

  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function playTone(type) {
  if (!audioContext) {
    return;
  }

  const toneMap = {
    hover: { frequency: 320, duration: 0.035, gain: 0.018 },
    move: { frequency: currentPlayer === "X" ? 520 : 390, duration: 0.08, gain: 0.045 },
    win: { frequency: 720, duration: 0.18, gain: 0.06 },
    draw: { frequency: 220, duration: 0.16, gain: 0.045 },
    restart: { frequency: 280, duration: 0.1, gain: 0.04 },
  };
  const tone = toneMap[type];
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();

  oscillator.type = type === "win" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(tone.frequency, audioContext.currentTime);
  gain.gain.setValueAtTime(tone.gain, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + tone.duration);

  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + tone.duration);
}

function updateStatus(message, winner = "") {
  statusText.textContent = message;
  statusText.classList.toggle("is-win", winner === "X" || winner === "O");
  statusText.classList.toggle("is-o-win", winner === "O");
}

function updateScores() {
  xScore.textContent = scores.X;
  oScore.textContent = scores.O;
  drawScore.textContent = scores.draw;
}

function setMode(mode) {
  gameMode = mode;
  const isAiMode = gameMode === "ai";

  twoPlayerModeButton.classList.toggle("is-active", !isAiMode);
  aiModeButton.classList.toggle("is-active", isAiMode);
  twoPlayerModeButton.setAttribute("aria-pressed", String(!isAiMode));
  aiModeButton.setAttribute("aria-pressed", String(isAiMode));

  scores = { X: 0, O: 0, draw: 0 };
  updateScores();
  restartGame(false);
}

function findWinner(state = gameState) {
  for (const line of winningLines) {
    const [a, b, c] = line;

    if (state[a] && state[a] === state[b] && state[a] === state[c]) {
      return {
        player: state[a],
        line,
      };
    }
  }

  return null;
}

function getStatusForTurn() {
  if (gameMode === "ai" && currentPlayer === aiPlayer) {
    return "AI is thinking";
  }

  if (gameMode === "ai") {
    return "Your turn";
  }

  return `Player ${currentPlayer}'s turn`;
}

function setBoardLock(isLocked) {
  cells.forEach((cell, index) => {
    cell.disabled = isLocked || Boolean(gameState[index]) || !gameActive;
  });
}

function finishGame(result) {
  gameActive = false;
  aiThinking = false;
  board.classList.add("is-finished");
  setBoardLock(true);

  if (result?.player) {
    scores[result.player] += 1;
    result.line.forEach((index) => cells[index].classList.add("is-winning"));
    updateStatus(
      gameMode === "ai" && result.player === aiPlayer ? "AI wins this round" : `Player ${result.player} wins`,
      result.player
    );
    playTone("win");
  } else {
    scores.draw += 1;
    updateStatus("It's a draw");
    playTone("draw");
  }

  updateScores();
}

function placeMove(index, player) {
  const cell = cells[index];

  gameState[index] = player;
  cell.textContent = player;
  cell.classList.add(player === "X" ? "is-x" : "is-o", "is-placed");
  cell.setAttribute("aria-label", `Cell marked ${player}`);
  cell.disabled = true;
  playTone("move");

  window.setTimeout(() => {
    cell.classList.remove("is-placed");
  }, 240);
}

function advanceTurn() {
  const winner = findWinner();

  if (winner) {
    finishGame(winner);
    return;
  }

  if (gameState.every(Boolean)) {
    finishGame(null);
    return;
  }

  currentPlayer = currentPlayer === "X" ? "O" : "X";
  updateStatus(getStatusForTurn());

  if (gameMode === "ai" && currentPlayer === aiPlayer) {
    queueAiMove();
  } else {
    setBoardLock(false);
  }
}

function handleCellClick(event) {
  ensureAudio();

  if (aiThinking) {
    return;
  }

  const index = cells.indexOf(event.currentTarget);

  if (!gameActive || gameState[index]) {
    return;
  }

  placeMove(index, currentPlayer);
  advanceTurn();
}

function queueAiMove() {
  aiThinking = true;
  setBoardLock(true);

  window.setTimeout(() => {
    if (!gameActive || currentPlayer !== aiPlayer) {
      return;
    }

    const index = getBestAiMove();
    aiThinking = false;
    placeMove(index, aiPlayer);
    advanceTurn();
  }, 520);
}

function getAvailableMoves(state) {
  return state
    .map((value, index) => (value ? null : index))
    .filter((index) => index !== null);
}

function scoreState(state, depth) {
  const winner = findWinner(state);

  if (winner?.player === aiPlayer) {
    return 10 - depth;
  }

  if (winner?.player === humanPlayer) {
    return depth - 10;
  }

  if (state.every(Boolean)) {
    return 0;
  }

  return null;
}

function minimax(state, player, depth = 0) {
  const result = scoreState(state, depth);

  if (result !== null) {
    return result;
  }

  const moves = getAvailableMoves(state);
  const scoresForMoves = moves.map((move) => {
    const nextState = [...state];
    nextState[move] = player;
    return minimax(nextState, player === aiPlayer ? humanPlayer : aiPlayer, depth + 1);
  });

  return player === aiPlayer ? Math.max(...scoresForMoves) : Math.min(...scoresForMoves);
}

function getBestAiMove() {
  const moves = getAvailableMoves(gameState);
  let bestScore = -Infinity;
  let bestMove = moves[0];

  moves.forEach((move) => {
    const nextState = [...gameState];
    nextState[move] = aiPlayer;
    const moveScore = minimax(nextState, humanPlayer, 0);

    if (moveScore > bestScore) {
      bestScore = moveScore;
      bestMove = move;
    }
  });

  return bestMove;
}

function restartGame(withSound = true) {
  if (withSound) {
    ensureAudio();
    playTone("restart");
  }

  currentPlayer = "X";
  gameState = Array(9).fill("");
  gameActive = true;
  aiThinking = false;
  board.classList.remove("is-finished");

  cells.forEach((cell) => {
    cell.textContent = "";
    cell.className = "cell";
    cell.setAttribute("aria-label", "Empty cell");
    cell.disabled = false;
  });

  updateStatus(gameMode === "ai" ? "Your turn" : "Player X starts");
}

function handleBoardMove(event) {
  const rect = boardWrap.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const xPercent = x / rect.width - 0.5;
  const yPercent = y / rect.height - 0.5;

  board.style.setProperty("--rx", `${yPercent * -14}deg`);
  board.style.setProperty("--ry", `${xPercent * 14}deg`);
}

function resetTilt() {
  board.style.setProperty("--rx", "0deg");
  board.style.setProperty("--ry", "0deg");
}

cells.forEach((cell) => {
  cell.addEventListener("click", handleCellClick);
  cell.addEventListener("mouseenter", () => {
    playTone("hover");
  });
});

restartButton.addEventListener("click", () => restartGame());
twoPlayerModeButton.addEventListener("click", () => {
  ensureAudio();
  playTone("restart");
  setMode("pvp");
});
aiModeButton.addEventListener("click", () => {
  ensureAudio();
  playTone("restart");
  setMode("ai");
});
boardWrap.addEventListener("mousemove", handleBoardMove);
boardWrap.addEventListener("mouseleave", resetTilt);

updateScores();
