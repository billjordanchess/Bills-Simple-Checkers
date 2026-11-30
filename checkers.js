"use strict";

// Globals
const BLACK = 0, WHITE = 1, EMPTY = 0;
const BM = 1, BK = 2, WM = -1, WK = -2;
const MAX_PLY = 100;
const board = new Array(32).fill(0);
const squares = [], rank2 = [];
const history = [], gamelist = [], pvLines = [];
let side = BLACK, xside = WHITE, ply = 0, hply = 0;
let nodes = 0, deepest = 0, best_move = null;
for (let x = 0; x < 32; x++)
    history[x] = new Array(32).fill(0);

// Initialisation
function Square(r, c) {
    if (r < 0 || r > 7 || c < 0 || c > 7)
        return -1;
    return r * 4 + Math.floor(c / 2);
}
function SetSquares() {
    for (let x = 0; x < 32; x++) {
        const r = Math.floor(x / 4);
        const c = 2 * (x % 4) + 1 - r % 2;
        rank2[x] = r;
        squares[x] = {
            nw: Square(r - 1, c - 1), ne: Square(r - 1, c + 1),
            sw: Square(r + 1, c - 1), se: Square(r + 1, c + 1),
            nw2: Square(r - 2, c - 2), ne2: Square(r - 2, c + 2),
            sw2: Square(r + 2, c - 2), se2: Square(r + 2, c + 2)
        };
    }
}
function SetBoard() {
    board.fill(EMPTY);
    for (let x = 0; x < 12; x++)
        board[x] = BM;
    for (let x = 20; x < 32; x++)
        board[x] = WM;
    gamelist.length = 0;
    ply = hply = 0;
    side = BLACK;
    xside = WHITE;
}

// Move generation
function OwnPiece(s, p) {
    if (s === BLACK)
        return p > 0;
    return p < 0;
}
function Directions(p) {
    if (p === BM)
        return ["sw", "se"];
    if (p === WM)
        return ["nw", "ne"];
    return ["nw", "ne", "sw", "se"];
}
function AddMove(list, from, to) {
    list.push({
        from: from, to: to, jumps: 0, path: [to],
        between: [], captured: [], score: history[from][to]
    });
}
function GenMoves(s) {
    const list = [];
    for (let x = 0; x < 32; x++) {
        if (!OwnPiece(s, board[x]))
            continue;
        for (const d of Directions(board[x])) {
            const to = squares[x][d];
            if (to >= 0 && board[to] === EMPTY)
                AddMove(list, x, to);
        }
    }
    return list;
}
function CanCapture(s, sq, d) {
    const mid = squares[sq][d];
    const to = squares[sq][d + "2"];
    return to >= 0 && OwnPiece(s ^ 1, board[mid]) && board[to] === EMPTY;
}
function AnyCaptures(s) {
    for (let x = 0; x < 32; x++) {
        if (!OwnPiece(s, board[x]))
            continue;
        for (const d of Directions(board[x]))
            if (CanCapture(s, x, d))
                return true;
    }
    return false;
}
function Promoted(p, sq) {
    if (p === BM && rank2[sq] === 7)
        return BK;
    if (p === WM && rank2[sq] === 0)
        return WK;
    return p;
}
function AddCapture(list, from, sq, path, between, captured) {
    list.push({
        from: from, to: sq, jumps: path.length,
        path: path.slice(), between: between.slice(),
        captured: captured.slice(), score: 0
    });
}
function GenCapture(s, from, sq, p, list, path, between, captured) {
    let found = false;
    // A man reaching the king row must end its turn.
    if (path.length === 0 || Promoted(p, sq) === p) {
        for (const d of Directions(p)) {
            if (!CanCapture(s, sq, d))
                continue;
            const mid = squares[sq][d];
            const to = squares[sq][d + "2"];
            const victim = board[mid];
            if (between.includes(mid))
                continue;
            found = true;
            board[sq] = EMPTY;
            board[to] = p;
            // Captured pieces remain obstacles until the turn ends.
            path.push(to);
            between.push(mid);
            captured.push(victim);
            GenCapture(s, from, to, p, list, path, between, captured);
            captured.pop();
            between.pop();
            path.pop();
            board[to] = EMPTY;
            board[sq] = p;
        }
    }
    if (!found && path.length > 0)
        AddCapture(list, from, sq, path, between, captured);
}
function GenCaptures(s) {
    const list = [];
    for (let x = 0; x < 32; x++)
        if (OwnPiece(s, board[x]))
            GenCapture(s, x, x, board[x], list, [], [], []);
    return list;
}
function LegalMoves(s = side) {
    const list = GenCaptures(s);
    if (list.length > 0)
        return list;
    return GenMoves(s);
}

// Board updates
function MakeMove(m) {
    const p = board[m.from];
    let forty = 0;
    let k = 0;
    if (Math.abs(p) === 2 && m.jumps === 0) {
        forty = 1;
        if (hply > 0)
            forty += gamelist[hply - 1].forty;
        k = GetKey();
    }
    gamelist.push({ move: m, last: p, forty: forty, key: k });
    board[m.from] = EMPTY;
    for (let i = 0; i < m.jumps; i++)
        board[m.between[i]] = EMPTY;
    board[m.to] = Promoted(p, m.to);
    side ^= 1;
    xside ^= 1;
    ply++;
    hply++;
}
function UnMakeMove() {
    if (hply === 0)
        return;
    const g = gamelist.pop();
    const m = g.move;
    board[m.to] = EMPTY;
    board[m.from] = g.last;
    for (let i = 0; i < m.jumps; i++)
        board[m.between[i]] = m.captured[i];
    side ^= 1;
    xside ^= 1;
    ply--;
    hply--;
}
function GetKey() {
    // Exact position key: no hash collisions.
    return board.join(",");
}
function Repetitions() {
    if (hply < 4)
        return 0;
    const forty = gamelist[hply - 1].forty;
    if (forty < 4)
        return 0;
    const key = GetKey();
    let count = 0;
    for (let i = hply - 4; i >= hply - forty; i -= 2)
        if (gamelist[i].key === key)
            count++;
    return count;
}
function Triple2() {
    return Repetitions() >= 1;
}
function FortyMoves() {
    if (hply === 0)
        return false;
    return gamelist[hply - 1].forty >= 80;
}

// Evaluation
const king = [
    1, 1, 1, 0,
    1, 6, 6, 2,
    2, 8, 8, 1,
    1, 8, 8, 2,
    2, 8, 8, 1,
    1, 8, 8, 2,
    2, 6, 6, 1,
    0, 1, 1, 1
];
const white_piece = [
    0, 0, 0, 0,
    4, 4, 4, 4,
    3, 3, 3, 3,
    2, 2, 2, 2,
    1, 1, 1, 1,
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0
];
const black_piece = [
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
    1, 1, 1, 1,
    2, 2, 2, 2,
    3, 3, 3, 3,
    4, 4, 4, 4,
    0, 0, 0, 0
];
function CountMoves(sq) {
    let c = 0;
    for (const d of Directions(board[sq]))
        if (board[squares[sq][d]] === EMPTY)
            c++;
    return c;
}
function Eval() {
    const score = [0, 0], mc = [0, 0];
    for (let x = 0; x < 32; x++) {
        switch (board[x]) {
            case WM:
                score[WHITE] += 20 + white_piece[x];
                mc[WHITE] += CountMoves(x);
                break;
            case WK:
                score[WHITE] += 30 + king[x];
                mc[WHITE] += CountMoves(x);
                break;
            case BM:
                score[BLACK] += 20 + black_piece[x];
                mc[BLACK] += CountMoves(x);
                break;
            case BK:
                score[BLACK] += 30 + king[x];
                mc[BLACK] += CountMoves(x);
                break;
        }
    }
    if (score[side] === 0 || (mc[side] === 0 && !AnyCaptures(side)))
        return -1000 + ply;
    if (score[xside] === 0)
        return 1000 - ply;
    return score[side] - score[xside] + mc[side] - mc[xside];
}

// Search
function Sort(list, start) {
    let best = start;
    for (let i = start + 1; i < list.length; i++)
        if (list[i].score > list[best].score)
            best = i;
    const m = list[start];
    list[start] = list[best];
    list[best] = m;
}
/*
function Search(alpha, beta, depth) {
    nodes++;
    pvLines[ply] = [];
    if (ply > deepest)
        deepest = ply;
    if (ply >= MAX_PLY)
        return Eval();
    let list = GenCaptures(side);
    const captures = list.length;
    if (captures > 1) {
        for (let x = 0; x < captures; x++) {
            let score = 0;
            for (const p of list[x].captured) {
                if (Math.abs(p) === 2)
                    score += 30;
                else
                    score += 20;
            }
            list[x].score = score;
        }
    }
    if (captures === 0) {
        if (depth < 0 && !AnyCaptures(xside)) {
            if (ply > 0 && (Triple2() || FortyMoves())) {
                if (GenMoves(side).length === 0)
                    return -1000 + ply;
                return 0;
            }
            return Eval();
        }
        list = GenMoves(side);
        if (list.length === 0)
            return -1000 + ply;
    }
    if (ply > 0 && (Triple2() || FortyMoves()))
        return 0;
    let bestscore = -Infinity;
    for (let x = 0; x < list.length; x++) {
        if (captures !== 1 && x < list.length - 1)
            Sort(list, x);
        const m = list[x];
        MakeMove(m);
        const score = -Search(-beta, -alpha, depth - 1);
        UnMakeMove();
        m.eval = score;
        if (score > bestscore) {
            bestscore = score;
            pvLines[ply] = [m].concat(pvLines[ply + 1]);
            if (ply === 0)
                best_move = m;
        }
        if (score > alpha) {
            if (score >= beta) {
                if (captures === 0)
                    history[m.from][m.to]++;
                return score;
            }
            alpha = score;
        }
    }
    return alpha;
}
*/
function Search(alpha, beta, depth) {
    nodes++;
    pvLines[ply] = [];
    if (ply > deepest)
        deepest = ply;
    if (ply >= MAX_PLY)
        return Eval();
    let list = GenCaptures(side);
    const captures = list.length;
    let bestscore = -Infinity;
    if (captures > 1) {
        for (let x = 0; x < captures; x++) {
            let score = 0;
            for (const p of list[x].captured) {
                if (Math.abs(p) === 2)
                    score += 30;
                else
                    score += 20;
            }
            list[x].score = score;
        }
    }
    if (captures > 0) {
        for (let x = 0; x < captures; x++) {
            if (x < captures - 1)
                Sort(list, x);
            const m = list[x];
            MakeMove(m);
            const score = -Search(-beta, -alpha, depth - 1);
            UnMakeMove();
            m.eval = score;
            if (score > bestscore) {
                bestscore = score;
                pvLines[ply] = [m].concat(pvLines[ply + 1]);
                if (ply === 0)
                    best_move = m;
            }
            if (score > alpha) {
                if (score >= beta) {
                    return score;
                }
                alpha = score;
            }
        }
        return alpha;
    }
    if (depth < 0 && !AnyCaptures(xside)) {
        if (ply > 0 && (Triple2() || FortyMoves())) {
            if (GenMoves(side).length === 0)
                return -1000 + ply;
            return 0;
        }
        return Eval();
    }
    list = GenMoves(side);
    if (list.length === 0)
        return -1000 + ply;
    if (ply > 0 && (Triple2() || FortyMoves()))
        return 0;

    for (let x = 0; x < list.length; x++) {
        if (x < list.length - 1)
            Sort(list, x);
        const m = list[x];
        MakeMove(m);
        const score = -Search(-beta, -alpha, depth - 1);
        UnMakeMove();
        m.eval = score;
        if (score > bestscore) {
            bestscore = score;
            pvLines[ply] = [m].concat(pvLines[ply + 1]);
            if (ply === 0)
                best_move = m;
        }
        if (score > alpha) {
            if (score >= beta) {
                history[m.from][m.to]++;
                return score;
            }
            alpha = score;
        }
    }
    return alpha;
}
function MoveText(m) {
    let separator = "-";
    if (m.jumps > 0)
        separator = "x";
    let text = String(m.from + 1);
    for (const sq of m.path)
        text += separator + (sq + 1);
    return text;
}
function Think(max_depth, report) {
    nodes = deepest = 0;
    best_move = null;
    const oldply = ply;
    ply = 0;
    for (let x = 0; x < 32; x++)
        history[x].fill(0);
    const started = Date.now();
    const list = LegalMoves();
    let score = -1000;
    if (list.length > 0) {
        for (let d = 1; d <= max_depth; d++) {
            score = Search(-1000, 1000, d);
            let pv = "";
            for (const m of pvLines[0])
                pv += MoveText(m) + " ";
            if (report)
                report({
                    depth: d, score: score, nodes: nodes,
                    deepest: deepest, time: Date.now() - started, pv: pv
                });
            if (list.length === 1)
                break;
        }
    }
    ply = oldply;
    return { move: best_move, score: score, nodes: nodes, deepest: deepest };
}

// Interface functions
function GetBoard() {
    const b = board.slice();
    for (let x = 0; x < 32; x++) {
        if (b[x] === WM)
            b[x] = 3;
        else if (b[x] === WK)
            b[x] = 4;
    }
    return b;
}
function LoadPosition(b, s = BLACK) {
    if (b.length !== 32 || (s !== BLACK && s !== WHITE))
        throw Error("Invalid position");
    for (const p of b)
        if (!Number.isInteger(+p) || +p < 0 || +p > 4)
            throw Error("Expected 32 digits (0-4)");
    SetBoard();
    for (let x = 0; x < 32; x++) {
        board[x] = +b[x];
        if (board[x] === 3)
            board[x] = WM;
        else if (board[x] === 4)
            board[x] = WK;
    }
    side = s;
    xside = s ^ 1;
}
function Result() {
    
    if (LegalMoves().length === 0) {
        if (side === BLACK)
            return "White wins";
        return "Black wins";
    }
    if (Repetitions() >= 2)
        return "Draw by Repetition";
    if (FortyMoves())
        return "Draw by 40 Move Rule";
    return "";
}
function SaveFEN(b, s) {
    const lists = [[], []];
    for (let i = 0; i < 32; i++) {
        if (b[i] === 0)
            continue;
        let colour = BLACK;
        if (b[i] >= 3)
            colour = WHITE;
        let text = String(i + 1);
        if (b[i] === 2 || b[i] === 4)
            text = "K" + text;
        lists[colour].push(text);
    }
    let text = "B";
    if (s === WHITE)
        text = "W";
    return text + ":W" + lists[WHITE].join(",") + ":B" + lists[BLACK].join(",");
}
function LoadFEN(fen) {
    const parts = fen.trim().toUpperCase().replace(/\.$/, "").split(":");
    if (parts.length !== 3 || !/^[BW]$/.test(parts[0]))
        throw Error("Invalid checkers FEN");
    const b = new Array(32).fill(0), seen = [];
    for (let i = 1; i < 3; i++) {
        const t = parts[i].trim(), c = t[0];
        if (!/^[BW]$/.test(c) || seen.includes(c))
            throw Error("Invalid FEN colour");
        seen.push(c);
        if (t.length === 1)
            continue;
        for (const item of t.slice(1).split(",")) {
            const m = /^(K?)([1-9][0-9]?)(?:-([1-9][0-9]?))?$/.exec(item.trim());
            if (!m)
                throw Error("Invalid FEN square");
            const first = +m[2];
            let last = first;
            if (m[3])
                last = +m[3];
            if (last > 32 || last < first)
                throw Error("Invalid FEN square range");
            let p = 1;
            if (c === "W")
                p = 3;
            if (m[1])
                p++;
            for (let n = first; n <= last; n++) {
                if (b[n - 1])
                    throw Error("Duplicate FEN square");
                b[n - 1] = p;
            }
        }
    }
    let s = BLACK;
    if (parts[0] === "W")
        s = WHITE;
    LoadPosition(b, s);
}
function EngineMessage(a, reply) {
    try {
        let info;
        if (a.cmd === "new")
            SetBoard();
        else if (a.cmd === "load") {
            if (a.fen !== undefined)
                LoadFEN(a.fen);
            else
                LoadPosition(a.board, a.side);
        }
        else if (a.cmd === "undo")
            UnMakeMove();
        else if (a.cmd === "play") {
            let chosen = null;
            for (const m of LegalMoves()) {
                if (m.from === a.from && m.to === a.to &&
                    (!a.path || m.path.join(",") === a.path.join(","))) {
                    chosen = m;
                    break;
                }
            }
            if (!chosen)
                throw Error("Illegal move");
            MakeMove(chosen);
        }
        else if (a.cmd === "think" && !Result()) {
            info = Think(a.depth, function (v) { reply({ progress: v }); });
            if (info.move)
                MakeMove(info.move);
        }
        reply({ board: GetBoard(), side: side, legal: LegalMoves(), result: Result(), info: info });
    }
    catch (err) {
        reply({ error: err.message });
    }
}
SetSquares();
SetBoard();
if (typeof self !== "undefined" && typeof document === "undefined")
    self.onmessage = function (e) {
        EngineMessage(e.data, function (a) { self.postMessage(a); });
    };
if (typeof module !== "undefined")
    module.exports = {
        SetBoard, GetBoard, LoadPosition, LegalMoves, GenMoves,
        GenCaptures, AnyCaptures, MakeMove, UnMakeMove, Think, Eval,
        SaveFEN, LoadFEN, EngineMessage, get side() { return side; },
        get result() { return Result(); }
    };
