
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
                addObject(type);
            });

        });

    $("clear").addEventListener("click", clearObjects);

    $("reset").addEventListener("click", reset);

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

    reset();

    Render.run(render);

    Runner.run(runner, engine);

})();
