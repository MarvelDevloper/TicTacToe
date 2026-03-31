const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// ============================================================
// WINNING COMBINATIONS for a 3x3 Tic-Tac-Toe board
// Each inner array holds 3 cell indices that form a winning line
// ============================================================
const winningCombinations = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
  [0, 4, 8], [2, 4, 6]             // Diagonals
];

// Helper: Check if a specific player has won
function checkWinner(board, player) {
  for (let i = 0; i < winningCombinations.length; i++) {
    const [a, b, c] = winningCombinations[i];
    if (board[a] === player && board[b] === player && board[c] === player) {
      return true;
    }
  }
  return false;
}

// Helper: Get available moves (indices of empty cells)
function getEmptyIndices(board) {
  let empty = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) {
      empty.push(i);
    }
  }
  return empty;
}

// Helper: Convert cell index (0-8) to a human-readable label like "Top-Left"
function cellLabel(index) {
  const labels = [
    'Top-Left',    'Top-Center',    'Top-Right',
    'Mid-Left',    'Center',        'Mid-Right',
    'Bottom-Left', 'Bottom-Center', 'Bottom-Right'
  ];
  return labels[index];
}

// ============================================================
// MINIMAX ALGORITHM (with detailed analysis logging)
//
//  How it works:
//  1. Look at the board. If someone already won or it's a draw,
//     return a score: +10 (AI wins), -10 (human wins), 0 (draw).
//  2. Otherwise, try every empty cell as a possible move.
//  3. For each move, recursively call minimax to see what happens.
//  4. AI ("O") picks the move with the HIGHEST score (maximize).
//     Human ("X") picks the move with the LOWEST score (minimize).
//  5. This guarantees the AI plays OPTIMALLY — never loses!
//
//  "depth" tracks how many moves deep we are (used to prefer
//   faster wins over slower ones).
// ============================================================
let nodesEvaluated = 0; // Counter to track how many board states we check

function minimax(newBoard, player, depth) {
  // 1. TERMINAL STATES — base cases for recursion
  const availSpots = getEmptyIndices(newBoard);

  if (checkWinner(newBoard, 'X')) {
    return { score: -10 + depth }; // Human won. Adding depth makes AI prefer longer losses
  } else if (checkWinner(newBoard, 'O')) {
    return { score: 10 - depth };  // AI won. Subtracting depth makes AI prefer faster wins
  } else if (availSpots.length === 0) {
    return { score: 0 };           // Draw — no one wins
  }

  // 2. RECURSIVE EXPLORATION — try every possible move
  const moves = [];

  for (let i = 0; i < availSpots.length; i++) {
    nodesEvaluated++; // count this evaluation

    const move = {};
    const currIndex = availSpots[i];
    move.index = currIndex;

    // Make the move on our temporary board
    newBoard[currIndex] = player;

    // Call minimax recursively for the OPPONENT
    if (player === 'O') {
      const result = minimax(newBoard, 'X', depth + 1);
      move.score = result.score;
    } else {
      const result = minimax(newBoard, 'O', depth + 1);
      move.score = result.score;
    }

    // BACKTRACK — undo the move so we can try the next one
    newBoard[currIndex] = null;

    moves.push(move);
  }

  // 3. CHOOSE THE BEST MOVE
  let bestMoveIndex;
  if (player === 'O') {
    // AI wants to MAXIMIZE score
    let bestScore = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      if (moves[i].score > bestScore) {
        bestScore = moves[i].score;
        bestMoveIndex = i;
      }
    }
  } else {
    // Human wants to MINIMIZE score
    let bestScore = Infinity;
    for (let i = 0; i < moves.length; i++) {
      if (moves[i].score < bestScore) {
        bestScore = moves[i].score;
        bestMoveIndex = i;
      }
    }
  }

  return moves[bestMoveIndex];
}

// ============================================================
// API ENDPOINT: POST /api/play
//
// Receives the current board, runs Minimax, and returns:
//  - The best move index
//  - The updated board
//  - analysis: detailed breakdown of ALL moves considered
//  - nodesEvaluated: total board states the AI checked
// ============================================================
app.post('/api/play', (req, res) => {
  const { board } = req.body;

  if (!board || board.length !== 9) {
    return res.status(400).json({ error: "Invalid board" });
  }

  // Check if game is already over
  if (checkWinner(board, 'X') || checkWinner(board, 'O') || getEmptyIndices(board).length === 0) {
    return res.json({ gameOver: true, board, analysis: [] });
  }

  // Reset the counter before running minimax
  nodesEvaluated = 0;

  // ---- STEP 1: Evaluate ALL top-level moves to build the analysis ----
  const availSpots = getEmptyIndices(board);
  const allMoves = []; // We'll store { index, score, label, isBest } for each

  for (let i = 0; i < availSpots.length; i++) {
    const cellIndex = availSpots[i];

    // Temporarily place AI's move
    board[cellIndex] = 'O';

    // Run minimax from the HUMAN's perspective (next turn is human's)
    const result = minimax(board, 'X', 1);

    // Undo the move
    board[cellIndex] = null;

    allMoves.push({
      index: cellIndex,
      label: cellLabel(cellIndex),
      score: result.score
    });
  }

  // ---- STEP 2: Find the best move (highest score for AI) ----
  let bestScore = -Infinity;
  let bestIndex = -1;
  for (let i = 0; i < allMoves.length; i++) {
    if (allMoves[i].score > bestScore) {
      bestScore = allMoves[i].score;
      bestIndex = allMoves[i].index;
    }
  }

  // Mark each move as best or not, and add a human-readable verdict
  const analysis = allMoves.map((m) => {
    const isBest = m.index === bestIndex;

    // Give a simple verdict based on score
    let verdict;
    if (m.score > 0) {
      verdict = 'AI can WIN from here';
    } else if (m.score < 0) {
      verdict = 'AI would LOSE from here';
    } else {
      verdict = 'This leads to a DRAW';
    }

    return {
      cellIndex: m.index,
      cellLabel: m.label,
      score: m.score,
      verdict: verdict,
      isBest: isBest
    };
  });

  // ---- STEP 3: Apply the best move to the board ----
  board[bestIndex] = 'O';

  // Respond with full details
  res.json({
    move: bestIndex,
    moveLabel: cellLabel(bestIndex),
    newBoard: board,
    nodesEvaluated: nodesEvaluated,
    analysis: analysis
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
