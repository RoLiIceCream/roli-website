
(() => {

    if (typeof Matter === "undefined") {
        document.getElementById("world").textContent =
            "Physics engine failed to load. Please reload.";
        return;
    }

    const {
        Engine,
        Render,
        Runner,
        Bodies,
        Body,
        Composite,
        Mouse,
        MouseConstraint,
        Events
    } = Matter;

    const $ = id => document.getElementById(id);

    const WIDTH = 900;
    const HEIGHT = 500;
    const MAX_OBJECTS = 150;

    const engine = Engine.create();

    engine.gravity.y = 1;

    const render = Render.create({
        element: $("world"),
        engine: engine,
        options: {
            width: WIDTH,
            height: HEIGHT,
            wireframes: false,
            background: "#000000",
            pixelRatio: window.devicePixelRatio || 1
        }
    });

    const runner = Runner.create();

    const objects = [];


let selected = null;

const undoStack = [];
const redoStack = [];

const HISTORY_LIMIT = 100;

function snapshot() {
    return objects.map(body => ({
        vertices: body.vertices.map(v => ({
            x: v.x,
            y: v.y
        })),
        x: body.position.x,
        y: body.position.y,
        angle: body.angle,
        mass: body.isStatic
            ? (body._original?.mass || 1)
            : body.mass,
        isStatic: body.isStatic,
        restitution: body.restitution,
        friction: body.friction,
        velocity: { ...body.velocity },
        angularVelocity: body.angularVelocity,
        circleRadius: body.circleRadius || 0
    }));
}

function updateHistoryButtons() {
    $("undo").disabled = undoStack.length === 0;
    $("redo").disabled = redoStack.length === 0;
}

function remember() {
    undoStack.push(snapshot());

    if (undoStack.length > HISTORY_LIMIT) {
        undoStack.shift();
    }

    redoStack.length = 0;

    updateHistoryButtons();
}

function restore(data) {
    clearObjects();
    selected = null;

    data.forEach(item => {
        const options = {
            restitution: item.restitution,
            friction: item.friction,
            frictionAir: 0.001,
            render: { ...objectStyle }
        };

        const body = item.circleRadius
            ? Bodies.circle(
                item.x, item.y,
                item.circleRadius, options
            )
            : Bodies.fromVertices(
                item.x, item.y,
                [item.vertices], options
            );

        Body.setMass(body, item.mass);

        if (item.circleRadius) {
            Body.setAngle(body, item.angle);
        } else {
            body.angle = item.angle;
            body.anglePrev = item.angle;
        }

        Body.setStatic(body, item.isStatic);

        if (!item.isStatic) {
            Body.setVelocity(body, item.velocity);
            Body.setAngularVelocity(
                body, item.angularVelocity
            );
        }

        objects.push(body);
        Composite.add(engine.world, body);
    });

    updateInspector();
    updateHistoryButtons();
}

function undo() {
    if (!undoStack.length) return;

    redoStack.push(snapshot());
    restore(undoStack.pop());
}

function redo() {
    if (!redoStack.length) return;

    undoStack.push(snapshot());
    restore(redoStack.pop());
}

function updateInspector() {
    $("object-controls").disabled = !selected;

    $("selection-info").textContent = selected
        ? "Selected object #" + selected.id
        : "No object selected";

    if (!selected) return;

    $("object-mass").value = selected.isStatic
        ? selected._original?.mass || 1
        : selected.mass.toFixed(2);

    $("object-angle").value = Math.round(
        selected.angle * 180 / Math.PI
    );

    $("freeze").textContent = selected.isStatic
        ? "Unfreeze"
        : "Freeze";
}

function selectObject(body) {
    selected = body;
    updateInspector();
}

function deleteSelected() {
    if (!selected) return;

    remember();

    Composite.remove(engine.world, selected);

    objects.splice(objects.indexOf(selected), 1);

    selectObject(null);
}

function duplicateSelected() {
    if (!selected || objects.length >= MAX_OBJECTS) return;

    remember();

    const body = selected;

    const options = {
        restitution: body.restitution,
        friction: body.friction,
        render: { ...objectStyle }
    };

    const copy = body.circleRadius
        ? Bodies.circle(
            body.position.x + 30,
            body.position.y - 30,
            body.circleRadius,
            options
        )
        : Bodies.fromVertices(
            body.position.x + 30,
            body.position.y - 30,
            [body.vertices],
            options
        );

    Body.setMass(
        copy,
        body.isStatic
            ? body._original?.mass || 1
            : body.mass
    );

    Body.setStatic(copy, body.isStatic);

    objects.push(copy);
    Composite.add(engine.world, copy);

    selectObject(copy);
}


    let paused = false;
    let showVectors = false;
    let fps = 0;

    const objectStyle = {
        fillStyle: "#000000",
        strokeStyle: "#00FFFF",
        lineWidth: 2
    };

    const wallStyle = {
        fillStyle: "#00FFFF",
        strokeStyle: "#00FFFF",
        lineWidth: 1
    };

    const walls = [

        Bodies.rectangle(
            WIDTH / 2, HEIGHT + 24,
            WIDTH + 100, 50,
            { isStatic: true, render: wallStyle }
        ),

        Bodies.rectangle(
            WIDTH / 2, -24,
            WIDTH + 100, 50,
            { isStatic: true, render: wallStyle }
        ),

        Bodies.rectangle(
            -24, HEIGHT / 2,
            50, HEIGHT + 100,
            { isStatic: true, render: wallStyle }
        ),

        Bodies.rectangle(
            WIDTH + 24, HEIGHT / 2,
            50, HEIGHT + 100,
            { isStatic: true, render: wallStyle }
        )

    ];

    Composite.add(engine.world, walls);

    const mouse = Mouse.create(render.canvas);

    const mouseConstraint = MouseConstraint.create(
        engine,
        {
            mouse: mouse,
            constraint: {
                stiffness: 0.2,
                render: {
                    visible: false
                }
            }
        }
    );

    Composite.add(engine.world, mouseConstraint);

    render.mouse = mouse;

    // Match mouse coordinates to the responsive canvas.

    function updateMouseScale() {

        const rect = render.canvas.getBoundingClientRect();

        if (!rect.width || !rect.height) return;

        Mouse.setScale(mouse, {
            x: WIDTH / rect.width *
                render.canvas.clientWidth / WIDTH,
            y: HEIGHT / rect.height *
                render.canvas.clientHeight / HEIGHT
        });

    }

    window.addEventListener("resize", updateMouseScale);

    updateMouseScale();

    function addObject(type) {

        if (objects.length >= MAX_OBJECTS) return;

        const size = Number($("size").value);

        const x = 100 + Math.random() * (WIDTH - 200);
        const y = 60 + Math.random() * 80;

        const options = {
            restitution: Number($("bounce").value) / 100,
            friction: Number($("friction").value) / 100,
            frictionAir: 0.001,
            render: { ...objectStyle }
        };

        let body;

        switch (type) {

            case "circle":

                body = Bodies.circle(
                    x, y, size / 2, options
                );

                break;

            case "square":

                body = Bodies.rectangle(
                    x, y, size, size, options
                );

                break;

            case "rectangle":

                body = Bodies.rectangle(
                    x, y, size * 2, size, options
                );

                break;

            case "platform":

                body = Bodies.rectangle(
                    x, HEIGHT / 2,
                    size * 3, 15,
                    {
                        ...options,
                        isStatic: true
                    }
                );

                break;

        }

        if (!body) return;

        if (!body.isStatic) {

            Body.setMass(
                body,
                Number($("mass").value)
            );

        }

        objects.push(body);

        Composite.add(engine.world, body);

    }

    function clearObjects() {

        mouseConstraint.body = null;
        mouseConstraint.constraint.bodyB = null;

        objects.forEach(body => {
            Composite.remove(engine.world, body);
        });

        objects.length = 0;

    }

    function setGravity(value) {

        $("gravity").value = value;
        $("gravity-value").textContent = value;

        engine.gravity.y = Number(value) / 9.8;

    }

    function setPaused(value) {

        paused = value;

        runner.enabled = !paused;

        $("pause").textContent =
            paused ? "Resume" : "Pause";

    }

    function reset() {

        clearObjects();

        $("bounce").value = 80;
        $("friction").value = 10;
        $("mass").value = 1;
        $("size").value = 40;
        $("speed").value = 1;

        $("bounce-value").textContent = 80;
        $("friction-value").textContent = 10;
        $("mass-value").textContent = 1;
        $("size-value").textContent = 40;
        $("speed-value").textContent = 1;

        $("vectors").checked = false;

        showVectors = false;

        engine.timing.timeScale = 1;

        setGravity(9.8);
        setPaused(false);

        addObject("circle");
        addObject("square");
        addObject("rectangle");

    }

    ["circle", "square", "rectangle", "platform"]
        .forEach(type => {

            $(type).addEventListener("click", () => {
    if (objects.length >= MAX_OBJECTS) return;

    remember();
    addObject(type);
});

        });

$("clear").addEventListener("click", () => {
    remember();
    clearObjects();
    selectObject(null);
});

$("reset").addEventListener("click", () => {
    remember();
    reset();
    selectObject(null);
});

    $("pause").addEventListener("click", () => {
        setPaused(!paused);
    });

    $("gravity").addEventListener("input", event => {
        setGravity(event.target.value);
    });

    document.querySelectorAll("[data-gravity]")
        .forEach(button => {

            button.addEventListener("click", () => {
                setGravity(button.dataset.gravity);
            });

        });

    $("speed").addEventListener("input", event => {

        const value = Number(event.target.value);

        $("speed-value").textContent = value;

        engine.timing.timeScale = value;

    });

    $("bounce").addEventListener("input", event => {

        const value = Number(event.target.value);

        $("bounce-value").textContent = value;

        objects.forEach(body => {
            body.restitution = value / 100;
        });

    });

    $("friction").addEventListener("input", event => {

        const value = Number(event.target.value);

        $("friction-value").textContent = value;

        objects.forEach(body => {
            body.friction = value / 100;
        });

    });

    $("mass").addEventListener("input", event => {

        const value = Number(event.target.value);

        $("mass-value").textContent = value;

        objects.forEach(body => {

            if (!body.isStatic) {
                Body.setMass(body, value);
            }

        });

    });

    $("size").addEventListener("input", event => {

        $("size-value").textContent =
            event.target.value;

    });

    $("vectors").addEventListener("change", event => {
        showVectors = event.target.checked;
    });

    Events.on(render, "afterRender", () => {

        if (!showVectors) return;

        const ctx = render.context;

        Render.startViewTransform(render);

        ctx.strokeStyle = "#00FFFF";
        ctx.lineWidth = 2;

        objects.forEach(body => {

            if (body.isStatic) return;

            const x = body.position.x;
            const y = body.position.y;

            const vx = body.velocity.x * 5;
            const vy = body.velocity.y * 5;

            if (Math.hypot(vx, vy) < 2) return;

            const endX = x + vx;
            const endY = y + vy;

            const angle = Math.atan2(vy, vx);

            ctx.beginPath();

            ctx.moveTo(x, y);
            ctx.lineTo(endX, endY);

            ctx.lineTo(
                endX - 8 * Math.cos(angle - Math.PI / 6),
                endY - 8 * Math.sin(angle - Math.PI / 6)
            );

            ctx.moveTo(endX, endY);

            ctx.lineTo(
                endX - 8 * Math.cos(angle + Math.PI / 6),
                endY - 8 * Math.sin(angle + Math.PI / 6)
            );

            ctx.stroke();

        });

        Render.endViewTransform(render);

    });

    let lastFrame = performance.now();

    Events.on(render, "afterRender", () => {

        const now = performance.now();
        const delta = now - lastFrame;

        if (delta > 0) {
            fps = fps * 0.9 + (1000 / delta) * 0.1;
        }

        lastFrame = now;

    });

    setInterval(() => {

        $("stats").textContent =
            "Objects: " + objects.length +
            " / " + MAX_OBJECTS +
            " | FPS: " + Math.round(fps) +
            (paused ? " | PAUSED" : "");

    }, 250);

    document.addEventListener("keydown", event => {

        if (
            event.code === "Space" &&
            !event.repeat &&
            !event.target.closest("input, button, a")
        ) {

            event.preventDefault();

            setPaused(!paused);

        }

    });

    document.addEventListener("visibilitychange", () => {

        if (document.hidden) {
            setPaused(true);
        }

    });


$("undo").addEventListener("click", undo);
$("redo").addEventListener("click", redo);

$("delete-object").addEventListener(
    "click", deleteSelected
);

$("duplicate").addEventListener(
    "click", duplicateSelected
);

$("deselect").addEventListener("click", () => {
    selectObject(null);
});

$("freeze").addEventListener("click", () => {
    if (!selected) return;

    remember();

    Body.setStatic(selected, !selected.isStatic);

    updateInspector();
});

$("object-mass").addEventListener("change", () => {
    if (!selected || selected.isStatic) return;

    const value = Number($("object-mass").value);

    if (!Number.isFinite(value) || value <= 0) {
        updateInspector();
        return;
    }

    remember();

    Body.setMass(selected, value);

    updateInspector();
});

$("object-angle").addEventListener("change", () => {
    if (!selected) return;

    const value = Number($("object-angle").value);

    if (!Number.isFinite(value)) return;

    remember();

    Body.setAngle(
        selected,
        value * Math.PI / 180
    );

    updateInspector();
});

render.canvas.addEventListener("pointerdown", event => {
    const rect = render.canvas.getBoundingClientRect();

    const point = {
        x: (event.clientX - rect.left)
            * WIDTH / rect.width,
        y: (event.clientY - rect.top)
            * HEIGHT / rect.height
    };

    const hits = Matter.Query.point(objects, point);

    selectObject(hits[hits.length - 1] || null);

    if (selected && !selected.isStatic && !paused) {
        remember();
    }
});

Events.on(render, "afterRender", () => {
    if (!selected) return;

    const ctx = render.context;
    const bounds = selected.bounds;

    Render.startViewTransform(render);

    ctx.save();
    ctx.strokeStyle = "#00FFFF";
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);

    ctx.strokeRect(
        bounds.min.x - 6,
        bounds.min.y - 6,
        bounds.max.x - bounds.min.x + 12,
        bounds.max.y - bounds.min.y + 12
    );

    ctx.restore();

    Render.endViewTransform(render);
});

document.addEventListener("keydown", event => {
    if (
        event.target.closest(
            "input, textarea, select, [contenteditable]"
        )
    ) return;

    const key = event.key.toLowerCase();
    const modifier = event.metaKey || event.ctrlKey;

    if (modifier && key === "z") {
        event.preventDefault();

        if (event.shiftKey) {
            redo();
        } else {
            undo();
        }
    }

    if (modifier && key === "y") {
        event.preventDefault();
        redo();
    }

    if (modifier && key === "d") {
        event.preventDefault();
        duplicateSelected();
    }

    if (key === "delete" || key === "backspace") {
        event.preventDefault();
        deleteSelected();
    }

    if (key === "escape") {
        selectObject(null);
    }
});


    reset();

    Render.run(render);

    Runner.run(runner, engine);

})();
