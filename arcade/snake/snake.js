
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreDisplay = document.getElementById("score");
const highDisplay = document.getElementById("high-score");
const message = document.getElementById("game-message");

const cell = 20;
const size = 20;

let snake;
let food;
let direction;
let nextDirection;
let score;
let timer;
let state = "ready";

let highScore = 0;

try {
    highScore = Number(
        localStorage.getItem("roli-snake-highscore")
    ) || 0;
} catch {}

highDisplay.textContent = highScore;

function reset() {
    clearTimeout(timer);

    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];

    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };

    score = 0;
    scoreDisplay.textContent = score;

    food = generateFood();
    draw();
}

function generateFood() {
    const available = [];

    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            if (!snake.some(
                part => part.x === x && part.y === y
            )) {
                available.push({ x, y });
            }
        }
    }

    if (available.length === 0) {
        return null;
    }

    return available[
        Math.floor(Math.random() * available.length)
    ];
}

function draw() {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#00FFFF";

    snake.forEach(part => {
        ctx.fillRect(
            part.x * cell + 1,
            part.y * cell + 1,
            cell - 2,
            cell - 2
        );
    });

    if (food) {
        ctx.strokeStyle = "#00FFFF";
        ctx.lineWidth = 2;

        ctx.strokeRect(
            food.x * cell + 3,
            food.y * cell + 3,
            cell - 6,
            cell - 6
        );

        ctx.fillRect(
            food.x * cell + 8,
            food.y * cell + 8,
            4,
            4
        );
    }
}

function tick() {
    if (state !== "running") return;

    direction = { ...nextDirection };

    const head = {
        x: snake[0].x + direction.x,
        y: snake[0].y + direction.y
    };

    const eating =
        food &&
        head.x === food.x &&
        head.y === food.y;

    const body = eating
        ? snake
        : snake.slice(0, -1);

    const collision =
        head.x < 0 ||
        head.x >= size ||
        head.y < 0 ||
        head.y >= size ||
        body.some(part =>
            part.x === head.x &&
            part.y === head.y
        );

    if (collision) {
        endGame("Game Over");
        return;
    }

    snake.unshift(head);

    if (eating) {
        score += 10;
        scoreDisplay.textContent = score;

        if (score > highScore) {
            highScore = score;
            highDisplay.textContent = highScore;

            try {
                localStorage.setItem(
                    "roli-snake-highscore",
                    highScore
                );
            } catch {}
        }

        food = generateFood();

        if (!food) {
            draw();
            endGame("You Win!");
            return;
        }

    } else {
        snake.pop();
    }

    draw();

    const speed = Math.max(
        60,
        160 - Math.floor(score / 50) * 10
    );

    timer = setTimeout(tick, speed);
}

function startGame() {
    if (state === "running") return;

    if (state === "over" || state === "ready") {
        reset();
    }

    state = "running";
    message.hidden = true;

    clearTimeout(timer);
    timer = setTimeout(tick, 160);
}

function pauseGame() {
    if (state === "running") {
        state = "paused";
        clearTimeout(timer);
        message.textContent = "Paused";
        message.hidden = false;

    } else if (state === "paused") {
        startGame();
    }
}

function endGame(text) {
    state = "over";
    clearTimeout(timer);

    message.textContent = text + " | Score: " + score;
    message.hidden = false;
}

function restartGame() {
    reset();
    state = "ready";
    startGame();
}

function changeDirection(x, y) {
    if (state !== "running") return;

    if (
        x === -direction.x &&
        y === -direction.y
    ) return;

    nextDirection = { x, y };
}

document.addEventListener("keydown", event => {
    if (
        event.code === "Space" &&
        event.target.closest("button, a, input")
    ) return;

    const keys = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        w: [0, -1],
        s: [0, 1],
        a: [-1, 0],
        d: [1, 0]
    };

    const key = event.key.length === 1
        ? event.key.toLowerCase()
        : event.key;

    if (keys[key]) {
        event.preventDefault();
        changeDirection(...keys[key]);
    }

    if (event.code === "Space") {
        event.preventDefault();

        if (state === "ready" || state === "over") {
            startGame();
        } else {
            pauseGame();
        }
    }
});

document.querySelectorAll("[data-direction]")
    .forEach(button => {
        button.addEventListener("click", () => {
            const directions = {
                up: [0, -1],
                down: [0, 1],
                left: [-1, 0],
                right: [1, 0]
            };

            changeDirection(
                ...directions[button.dataset.direction]
            );
        });
    });

document.getElementById("start")
    .addEventListener("click", startGame);

document.getElementById("pause")
    .addEventListener("click", pauseGame);

document.getElementById("restart")
    .addEventListener("click", restartGame);

document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "running") {
        pauseGame();
    }
});

reset();
