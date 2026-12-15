
(() => {
    if (typeof Matter === 'undefined') {
        document.getElementById('world').textContent = 'Physics engine failed to load. Please reload.';
        return;
    }

    const {Engine, Render, Runner, Bodies, Body, Composite, Constraint, Events, Query, Vector} = Matter;
    const $ = id => document.getElementById(id);
    const WIDTH = 900, HEIGHT = 500, MAX_OBJECTS = 150, HISTORY_LIMIT = 100;

    const engine = Engine.create({constraintIterations: 4});

    const render = Render.create({
        element: $('world'),
        engine,
        options: {
            width: WIDTH,
            height: HEIGHT,
            wireframes: false,
            background: '#000000',
            pixelRatio: window.devicePixelRatio || 1
        }
    });

    const runner = Runner.create();

    const objects = [];
    const connections = [];
    const undoStack = [];
    const redoStack = [];

    const objectStyle = {
        fillStyle: '#000000',
        strokeStyle: '#00FFFF',
        lineWidth: 2
    };

    const wallStyle = {
        fillStyle: '#00FFFF',
        strokeStyle: '#00FFFF',
        lineWidth: 1
    };

    let selected = null;
    let selectedConnection = null;
    let tool = 'select';
    let pending = null;
    let drag = null;
    let paused = false;
    let showVectors = false;
    let fps = 0;

    Composite.add(engine.world, [
        Bodies.rectangle(
            WIDTH / 2, HEIGHT + 24,
            WIDTH + 100, 50,
            {isStatic: true, render: wallStyle}
        ),
        Bodies.rectangle(
            WIDTH / 2, -24,
            WIDTH + 100, 50,
            {isStatic: true, render: wallStyle}
        ),
        Bodies.rectangle(
            -24, HEIGHT / 2,
            50, HEIGHT + 100,
            {isStatic: true, render: wallStyle}
        ),
        Bodies.rectangle(
            WIDTH + 24, HEIGHT / 2,
            50, HEIGHT + 100,
            {isStatic: true, render: wallStyle}
        )
    ]);

    const massOf = b => b.plugin.roliMass || 1;

    function setMass(b, m) {
        b.plugin.roliMass = m;
        if (!b.isStatic) Body.setMass(b, m);
    }

    function freeze(b, value) {
        Body.setStatic(b, value);
        if (!value) Body.setMass(b, massOf(b));
    }

    function local(b, p) {
        return b
            ? Vector.rotate(Vector.sub(p, b.position), -b.angle)
            : {...p};
    }

    function world(b, p) {
        return b
            ? Vector.add(b.position, Vector.rotate(p, b.angle))
            : {...p};
    }

    function ends(c) {
        return [world(c.a, c.pa), world(c.b, c.pb)];
    }

    function makeBody(d) {
        const options = {
            restitution: d.restitution,
            friction: d.friction,
            frictionAir: 0.001,
            render: {...objectStyle}
        };

        const b = d.radius
            ? Bodies.circle(d.x, d.y, d.radius, options)
            : Bodies.rectangle(d.x, d.y, d.w, d.h, options);

        b.plugin.roliShape = {
            radius: d.radius,
            w: d.w,
            h: d.h
        };

        setMass(b, d.mass);
        Body.setAngle(b, d.angle || 0);
        freeze(b, !!d.static);

        if (!b.isStatic) {
            Body.setVelocity(b, d.velocity || {x: 0, y: 0});
            Body.setAngularVelocity(b, d.angularVelocity || 0);
        }

        objects.push(b);
        Composite.add(engine.world, b);

        return b;
    }

    function bodyData(b) {
        return {
            ...b.plugin.roliShape,
            x: b.position.x,
            y: b.position.y,
            angle: b.angle,
            mass: massOf(b),
            static: b.isStatic,
            restitution: b.restitution,
            friction: b.friction,
            velocity: {...b.velocity},
            angularVelocity: b.angularVelocity
        };
    }

    function makeConnection(d) {
        const c = {
            ...d,
            pa: {...d.pa},
            pb: {...d.pb}
        };

        c.joint = Constraint.create({
            bodyA: c.a || null,
            bodyB: c.b || null,
            pointA: c.a
                ? Vector.rotate(c.pa, c.a.angle)
                : {...c.pa},
            pointB: c.b
                ? Vector.rotate(c.pb, c.b.angle)
                : {...c.pb},
            length: c.length,
            stiffness: c.stiffness,
            damping: c.damping,
            render: {visible: false}
        });

        connections.push(c);
        Composite.add(engine.world, c.joint);

        return c;
    }

    function removeConnection(c) {
        Composite.remove(engine.world, c.joint);
        connections.splice(connections.indexOf(c), 1);

        if (selectedConnection === c) {
            selectedConnection = null;
        }
    }

    // UNDO AND REDO

    function snapshot() {
        return {
            bodies: objects.map(bodyData),

            connections: connections.map(c => ({
                a: objects.indexOf(c.a),
                b: objects.indexOf(c.b),
                pa: {...c.pa},
                pb: {...c.pb},
                type: c.type,
                length: c.length,
                stiffness: c.stiffness,
                damping: c.damping
            })),

            settings: Object.fromEntries(
                ['gravity', 'speed', 'bounce', 'friction', 'mass', 'size']
                    .map(k => [k, $(k).value])
            ),

            vectors: showVectors
        };
    }

    function historyButtons() {
        $('undo').disabled = !undoStack.length;
        $('redo').disabled = !redoStack.length;
    }

    function remember(s = snapshot()) {
        undoStack.push(s);

        if (undoStack.length > HISTORY_LIMIT) {
            undoStack.shift();
        }

        redoStack.length = 0;
        historyButtons();
    }

    function clearObjects() {
        endDrag(false);

        [...connections].forEach(removeConnection);

        objects.forEach(b => {
            Composite.remove(engine.world, b);
        });

        objects.length = 0;
        selected = null;
        selectedConnection = null;
        pending = null;

        updateInspector();
    }

    function restore(s) {
        clearObjects();

        s.bodies.forEach(makeBody);

        s.connections.forEach(c => {
            makeConnection({
                ...c,
                a: objects[c.a] || null,
                b: objects[c.b] || null
            });
        });

        Object.entries(s.settings).forEach(([k, v]) => {
            $(k).value = v;
            $(k + '-value').textContent = v;
        });

        setGravity(s.settings.gravity);
        engine.timing.timeScale = Number(s.settings.speed);

        showVectors = s.vectors;
        $('vectors').checked = showVectors;

        setTool('select');
        updateInspector();
        historyButtons();
    }

    function undo() {
        if (!undoStack.length) return;

        endDrag(false);
        redoStack.push(snapshot());
        restore(undoStack.pop());
    }

    function redo() {
        if (!redoStack.length) return;

        endDrag(false);
        undoStack.push(snapshot());
        restore(redoStack.pop());
    }

    // OBJECT AND CONNECTION INSPECTORS

    function updateInspector() {
        $('object-controls').disabled = !selected;

        $('selection-info').textContent = selected
            ? 'Selected object #' + selected.id
            : 'No object selected';

        if (selected) {
            $('object-mass').value = massOf(selected).toFixed(2);
            $('object-mass').disabled = selected.isStatic;

            $('object-angle').value = Math.round(
                selected.angle * 180 / Math.PI
            );

            $('freeze').textContent = selected.isStatic
                ? 'Unfreeze'
                : 'Freeze';
        }

        $('connection-controls').disabled = !selectedConnection;

        $('connection-info').textContent = selectedConnection
            ? selectedConnection.type.toUpperCase()
            : 'No connection selected';

        if (selectedConnection) {
            $('connection-length').value =
                Math.round(selectedConnection.length);

            $('connection-length').disabled =
                selectedConnection.type === 'hinge';

            $('connection-stiffness').value =
                Math.round(selectedConnection.stiffness * 100);

            $('connection-damping').value =
                Math.round(selectedConnection.damping * 100);
        }
    }

    function select(b = null, c = null) {
        selected = b;
        selectedConnection = c;
        updateInspector();
    }

    function deleteSelected() {
        if (!selected && !selectedConnection) return;

        remember();

        if (selectedConnection) {
            removeConnection(selectedConnection);
        } else {
            [...connections]
                .filter(c => c.a === selected || c.b === selected)
                .forEach(removeConnection);

            Composite.remove(engine.world, selected);
            objects.splice(objects.indexOf(selected), 1);
        }

        select();
    }

    function duplicate() {
        if (!selected || objects.length >= MAX_OBJECTS) return;

        remember();

        const d = bodyData(selected);

        select(makeBody({
            ...d,
            x: Math.min(WIDTH - 30, d.x + 30),
            y: Math.max(30, d.y - 30)
        }));
    }

    // SIMULATION CONTROLS

    function setPaused(v) {
        paused = v;
        runner.enabled = !v;
        $('pause').textContent = v ? 'Resume' : 'Pause';
    }

    function setTool(t) {
        endDrag(true);

        tool = t;
        pending = null;

        document.querySelectorAll('[data-tool]').forEach(b => {
            b.classList.toggle('active', b.dataset.tool === t);
            b.setAttribute(
                'aria-pressed',
                String(b.dataset.tool === t)
            );
        });

        $('world').classList.toggle('connecting', t !== 'select');

        $('tool-status').textContent =
            t === 'select'
                ? 'Select mode: click objects or connections'
                : t === 'hinge'
                    ? 'Hinge: click a pivot on an object'
                    : 'Click the first object';

        if (t !== 'select') {
            setPaused(true);
            select();
        }
    }

    function addObject(type) {
        if (objects.length >= MAX_OBJECTS) return;

        const s = Number($('size').value);

        makeBody({
            x: 100 + Math.random() * (WIDTH - 200),

            y: type === 'platform'
                ? HEIGHT / 2
                : 60 + Math.random() * 80,

            radius: type === 'circle' ? s / 2 : 0,

            w: type === 'platform'
                ? s * 3
                : type === 'rectangle'
                    ? s * 2
                    : s,

            h: type === 'platform' ? 15 : s,

            static: type === 'platform',
            mass: Number($('mass').value),
            restitution: Number($('bounce').value) / 100,
            friction: Number($('friction').value) / 100
        });
    }

    function setGravity(v) {
        $('gravity').value = v;
        $('gravity-value').textContent = v;
        engine.gravity.y = Number(v) / 9.8;
    }

    function reset() {
        clearObjects();
        setTool('select');

        Object.entries({
            bounce: 80,
            friction: 10,
            mass: 1,
            size: 40,
            speed: 1
        }).forEach(([k, v]) => {
            $(k).value = v;
            $(k + '-value').textContent = v;
        });

        showVectors = false;
        $('vectors').checked = false;

        engine.timing.timeScale = 1;

        setGravity(9.8);
        setPaused(false);

        ['circle', 'square', 'rectangle'].forEach(addObject);
    }

    // POINTER AND CONSTRUCTION TOOLS

    function pointer(e) {
        const r = render.canvas.getBoundingClientRect();

        return {
            x: (e.clientX - r.left) * WIDTH / r.width,
            y: (e.clientY - r.top) * HEIGHT / r.height
        };
    }

    function segmentDistance(p, a, b) {
        const d = Vector.sub(b, a);

        const t = Math.max(0, Math.min(1,
            Vector.dot(Vector.sub(p, a), d) /
            (Vector.dot(d, d) || 1)
        ));

        return Vector.magnitude(
            Vector.sub(p, Vector.add(a, Vector.mult(d, t)))
        );
    }

    function endDrag(commit) {
        if (!drag) return;

        if (drag.joint) {
            Composite.remove(engine.world, drag.joint);
        }

        if (commit && drag.moved) {
            remember(drag.before);
        }

        drag = null;
    }

    render.canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;

        const p = pointer(e);
        const hits = Query.point(objects, p);
        const b = hits.at(-1) || null;

        if (tool !== 'select') {
            if (!pending) {
                if (!b) return;

                pending = {
                    b,
                    p: local(b, snapPoint(p))
                };

                $('tool-status').textContent =
                    tool === 'anchor'
                        ? 'Click an empty fixed point'
                        : tool === 'hinge'
                            ? 'Click another object (or empty space for fixed pivot)'
                            : 'Click the second object';

                return;
            }

            if (b === pending.b) return;
            if (tool === 'anchor' && b) return;

            if (!b && !['anchor', 'hinge'].includes(tool)) {
                return;
            }

            const a = pending.b;
            const pa = pending.p;
            const first = world(a, pa);

            remember();

            const attachment = snapPoint(p);
            const pb = local(b, attachment);
            // Align the attachment points of a hinge.

            if (tool === 'hinge' && b) {
                Body.setPosition(
                    b,
                    Vector.add(b.position, Vector.sub(first, attachment))
                );
            }

            const fixed = tool === 'hinge' && !b
                ? first
                : pb;

            const c = makeConnection({
                a,
                b,
                pa,
                pb: fixed,
                type: tool,

                length: tool === 'hinge'
                    ? 0
                    : Vector.magnitude(Vector.sub(first, attachment)),

                stiffness: tool === 'spring' ? 0.04 : 0.95,
                damping: tool === 'spring' ? 0.1 : 0.05
            });

            setTool('select');
            select(null, c);

            return;
        }

        const c = [...connections].reverse().find(c =>
            segmentDistance(p, ...ends(c)) < 8
        );

        if (!b && c) {
            select(null, c);
            return;
        }

        select(b);

        if (!b) return;

        drag = {
            b,
            offset: Vector.sub(b.position, p),
            start: p,
            before: snapshot(),
            moved: false,
            joint: null
        };

        render.canvas.setPointerCapture(e.pointerId);
    });

    render.canvas.addEventListener('pointermove', e => {
        if (!drag) return;

        const p = pointer(e);

        if (
            !drag.moved &&
            Vector.magnitude(Vector.sub(p, drag.start)) < 3
        ) return;

        drag.moved = true;

        if (paused || drag.b.isStatic) {
          Body.setPosition(
                drag.b,
                snapPoint(Vector.add(p, drag.offset))
);
        } else {
            if (!drag.joint) {
                drag.joint = Constraint.create({
                    pointA: p,
                    bodyB: drag.b,
                    pointB: Vector.neg(drag.offset),
                    length: 0,
                    stiffness: 0.2,
                    render: {visible: false}
                });

                Composite.add(engine.world, drag.joint);
            }

            drag.joint.pointA = p;
        }
    });

    ['pointerup', 'pointercancel', 'lostpointercapture']
        .forEach(name => {
            render.canvas.addEventListener(
                name,
                () => endDrag(true)
            );
        });

    // TENSION-ONLY ROPE APPROXIMATION

    Events.on(engine, 'beforeUpdate', () => {
        connections.forEach(c => {
            if (c.type === 'rope') {
                const [a, b] = ends(c);

                c.joint.stiffness =
                    Vector.magnitude(Vector.sub(a, b)) > c.length
                        ? c.stiffness
                        : 0;

                c.joint.damping = c.joint.stiffness
                    ? c.damping
                    : 0;
            }
        });
    });

    // BUTTON EVENTS

    ['circle', 'square', 'rectangle', 'platform']
        .forEach(t => {
            $(t).addEventListener('click', () => {
                if (objects.length < MAX_OBJECTS) {
                    remember();
                    addObject(t);
                }
            });
        });

    $('clear').onclick = () => {
        remember();
        clearObjects();
        setTool('select');
    };

    $('reset').onclick = () => {
        remember();
        reset();
    };

    $('pause').onclick = () => {
        if (tool !== 'select') {
            setTool('select');
        }

        setPaused(!paused);
    };

    $('undo').onclick = undo;
    $('redo').onclick = redo;
    $('duplicate').onclick = duplicate;
    $('delete-object').onclick = deleteSelected;
    $('disconnect').onclick = deleteSelected;
    $('deselect').onclick = () => select();

    $('freeze').onclick = () => {
        if (selected) {
            remember();
            freeze(selected, !selected.isStatic);
            updateInspector();
        }
    };

    $('object-mass').onchange = () => {
        const v = Number($('object-mass').value);

        if (
            selected &&
            !selected.isStatic &&
            v >= 0.1 &&
            v <= 100
        ) {
            remember();
            setMass(selected, v);
        }

        updateInspector();
    };

    $('object-angle').onchange = () => {
        const v = Number($('object-angle').value);

        if (selected && Number.isFinite(v)) {
            remember();
            Body.setAngle(selected, v * Math.PI / 180);
        }

        updateInspector();
    };

    document.querySelectorAll('[data-tool]').forEach(b => {
        b.onclick = () => setTool(b.dataset.tool);
    });

    // CONNECTION PROPERTY EDITING

    ['length', 'stiffness', 'damping'].forEach(k => {
        $('connection-' + k).onchange = () => {
            const c = selectedConnection;
            const v = Number($('connection-' + k).value);

            if (
                !c ||
                !Number.isFinite(v) ||
                v < (k === 'stiffness' ? 1 : 0) ||
                v > (k === 'length' ? 1500 : 100)
            ) {
                updateInspector();
                return;
            }

            remember();

            c[k] = k === 'length' ? v : v / 100;
            c.joint[k] = c[k];

            updateInspector();
        };
    });

    // ENVIRONMENT SETTINGS

    ['gravity', 'speed', 'bounce', 'friction', 'mass', 'size']
        .forEach(k => {
            let before = null;

            $(k).addEventListener('pointerdown', () => {
                before = snapshot();
            });

            $(k).addEventListener('keydown', () => {
                if (!before) before = snapshot();
            });

            $(k).addEventListener('change', () => {
                if (before) remember(before);
                before = null;
            });

            $(k).addEventListener('input', () => {
                const v = Number($(k).value);

                $(k + '-value').textContent = v;

                if (k === 'gravity') setGravity(v);

                if (k === 'speed') {
                    engine.timing.timeScale = v;
                }

                if (k === 'bounce') {
                    objects.forEach(b => {
                        b.restitution = v / 100;
                    });
                }

                if (k === 'friction') {
                    objects.forEach(b => {
                        b.friction = v / 100;
                    });
                }

                if (k === 'mass') {
                    objects.forEach(b => {
                        if (!b.isStatic) setMass(b, v);
                    });
                }

                updateInspector();
            });
        });

    document.querySelectorAll('[data-gravity]').forEach(b => {
        b.onclick = () => {
            remember();
            setGravity(b.dataset.gravity);
        };
    });

    $('vectors').onchange = () => {
        showVectors = $('vectors').checked;
    };

    // CUSTOM CYAN RENDERING

    let lastFrame = performance.now();

    Events.on(render, 'afterRender', () => {
        const now = performance.now();
        const delta = now - lastFrame;

        lastFrame = now;

        if (delta > 0) {
            fps = fps * 0.9 + 1000 / delta * 0.1;
        }

        const ctx = render.context;

        Render.startViewTransform(render);

        ctx.save();
        ctx.strokeStyle = '#00FFFF';
        ctx.fillStyle = '#00FFFF';

        // Draw mechanical connections.

        connections.forEach(c => {
            const [a, b] = ends(c);
            const d = Vector.sub(b, a);
            const len = Vector.magnitude(d);

            ctx.lineWidth = c === selectedConnection ? 4 : 2;

            ctx.setLineDash(
                c.type === 'rope' ? [5, 4] : []
            );

            ctx.beginPath();
            ctx.moveTo(a.x, a.y);

            if (c.type === 'spring' && len > 1) {
                const n = {
                    x: -d.y / len,
                    y: d.x / len
                };

                for (let i = 1; i < 12; i++) {
                    const p = Vector.add(
                        Vector.add(a, Vector.mult(d, i / 12)),
                        Vector.mult(n, i % 2 ? 5 : -5)
                    );

                    ctx.lineTo(p.x, p.y);
                }

            } else if (c.type === 'rope' && len < c.length) {
                ctx.quadraticCurveTo(
                    (a.x + b.x) / 2,
                    (a.y + b.y) / 2 +
                        Math.min(80, (c.length - len) / 2),
                    b.x,
                    b.y
                );
            }

            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            ctx.setLineDash([]);

            [a, b].forEach(p => {
                ctx.beginPath();

                ctx.arc(
                    p.x,
                    p.y,
                    c.type === 'hinge' ? 6 : 3,
                    0,
                    Math.PI * 2
                );

                ctx.stroke();
            });
        });

        // Draw pending attachment point.

        if (pending) {
            const p = world(pending.b, pending.p);

            ctx.beginPath();
            ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Draw object selection outline.

        if (selected) {
            const b = selected.bounds;

            ctx.setLineDash([5, 5]);
            ctx.lineWidth = 1;

            ctx.strokeRect(
                b.min.x - 6,
                b.min.y - 6,
                b.max.x - b.min.x + 12,
                b.max.y - b.min.y + 12
            );

            ctx.setLineDash([]);
        }

        // Draw velocity vectors.

        if (showVectors) {
            objects.forEach(b => {
                if (b.isStatic) return;

                const a = b.position;
                const d = Vector.mult(b.velocity, 5);

                if (Vector.magnitude(d) < 2) return;

                const p = Vector.add(a, d);
                const angle = Math.atan2(d.y, d.x);

                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(p.x, p.y);

                for (const sign of [-1, 1]) {
                    ctx.moveTo(p.x, p.y);

                    ctx.lineTo(
                        p.x - 8 * Math.cos(
                            angle + sign * Math.PI / 6
                        ),
                        p.y - 8 * Math.sin(
                            angle + sign * Math.PI / 6
                        )
                    );
                }

                ctx.stroke();
            });
        }

        ctx.restore();

        Render.endViewTransform(render);
    });

    // STATISTICS

    setInterval(() => {
        $('stats').textContent =
            `Objects: ${objects.length} / ${MAX_OBJECTS}` +
            ` | Connections: ${connections.length}` +
            ` | FPS: ${Math.round(fps)}` +
            (paused ? ' | PAUSED' : '');
    }, 250);

    // KEYBOARD SHORTCUTS

    document.addEventListener('keydown', e => {
        if (
            e.target.closest(
                'input,textarea,select,[contenteditable]'
            )
        ) return;

        const k = e.key.toLowerCase();
        const mod = e.metaKey || e.ctrlKey;

        if (mod && ['z', 'y', 'd'].includes(k)) {
            e.preventDefault();

            if (k === 'z' && !e.shiftKey) {
                undo();
            } else if (k === 'd') {
                duplicate();
            } else {
                redo();
            }

        } else if (k === 'delete' || k === 'backspace') {
            e.preventDefault();
            deleteSelected();

        } else if (k === 'escape') {
            setTool('select');
            select();

        } else if (
            e.code === 'Space' &&
            !e.repeat &&
            !e.target.closest('button,a')
        ) {
            e.preventDefault();
            $('pause').click();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            setPaused(true);
        }
    });


    // WORLD MANAGEMENT

    const SAVE_KEY = 'roli-physics-autosave-v1';
    const PREF_KEY = 'roli-physics-preferences-v1';

    function status(message) {
        $('save-status').textContent = message;
    }

    function gridSettings() {
        return {
            grid: $('grid-toggle').checked,
            snap: $('snap-toggle').checked,
            spacing: Number($('grid-spacing').value)
        };
    }

    function snapPoint(p) {
        if (!$('snap-toggle').checked) return p;

        const spacing = Number($('grid-spacing').value);

        return {
            x: Math.round(p.x / spacing) * spacing,
            y: Math.round(p.y / spacing) * spacing
        };
    }

    function exportWorld() {
        return {
            format: 'RoLiIceCream Physics World',
            version: 1,
            savedAt: new Date().toISOString(),
            world: snapshot(),
            grid: gridSettings()
        };
    }

    function download(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');

        a.href = url;
        a.download = filename;

        document.body.appendChild(a);
        a.click();
        a.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    function timestamp() {
        return new Date()
            .toISOString()
            .replace(/[:.]/g, '-');
    }

    function saveWorld() {
        const data = JSON.stringify(
            exportWorld(), null, 2
        );

        download(
            new Blob([data], {
                type: 'application/json'
            }),
            'RoLi-World-' + timestamp() + '.json'
        );

        status('World exported successfully');
    }

    // VALIDATE IMPORTED WORLD FILES

    function validateWorld(data) {
        const fail = () => {
            throw new Error('Invalid world file');
        };

        const number = (v, min, max) =>
            typeof v === 'number' &&
            Number.isFinite(v) &&
            v >= min &&
            v <= max;

        const point = p =>
            p &&
            number(p.x, -1000000, 1000000) &&
            number(p.y, -1000000, 1000000);

        if (
            !data ||
            data.format !== 'RoLiIceCream Physics World' ||
            data.version !== 1
        ) fail();

        const s = data.world;

        if (
            !s ||
            !Array.isArray(s.bodies) ||
            !Array.isArray(s.connections) ||
            s.bodies.length > MAX_OBJECTS ||
            s.connections.length > 1000
        ) fail();

        for (const b of s.bodies) {
            if (
                !b ||
                !point(b) ||
                !number(b.radius, 0, 500) ||
                !number(b.w, 1, 1000) ||
                !number(b.h, 1, 1000) ||
                !number(b.mass, 0.1, 100) ||
                !number(b.angle, -1000000, 1000000) ||
                !number(b.restitution, 0, 1) ||
                !number(b.friction, 0, 1) ||
                !point(b.velocity) ||
                !number(b.angularVelocity, -10000, 10000) ||
                typeof b.static !== 'boolean'
            ) fail();
        }

        for (const c of s.connections) {
            if (
                !c ||
                !Number.isInteger(c.a) ||
                !Number.isInteger(c.b) ||
                c.a < 0 ||
                c.a >= s.bodies.length ||
                c.b < -1 ||
                c.b >= s.bodies.length ||
                c.a === c.b ||
                !point(c.pa) ||
                !point(c.pb) ||
                !['spring', 'rope', 'rod',
                    'hinge', 'anchor'].includes(c.type) ||
                !number(c.length, 0, 1500) ||
                !number(c.stiffness, 0.01, 1) ||
                !number(c.damping, 0, 1)
            ) fail();
        }

        const limits = {
            gravity: [-20, 30],
            speed: [0.1, 2],
            bounce: [0, 100],
            friction: [0, 100],
            mass: [0.1, 10],
            size: [20, 100]
        };

        if (!s.settings) fail();

        for (const [key, range] of Object.entries(limits)) {
            const value = s.settings[key];

            if (
                value === '' ||
                value === null ||
                !['string', 'number'].includes(typeof value) ||
                !number(Number(value), ...range)
            ) fail();
        }

        if (typeof s.vectors !== 'boolean') fail();

        if (
            !data.grid ||
            typeof data.grid.grid !== 'boolean' ||
            typeof data.grid.snap !== 'boolean' ||
            !number(data.grid.spacing, 10, 100)
        ) fail();

        return data;
    }

    function importWorld(data, recordHistory = true) {
        validateWorld(data);

        if (recordHistory) remember();

        setPaused(true);
        restore(data.world);

        $('grid-toggle').checked = data.grid.grid;
        $('snap-toggle').checked = data.grid.snap;
        $('grid-spacing').value = data.grid.spacing;

        $('grid-spacing-value').textContent =
            $('grid-spacing').value;

        status('World loaded successfully');
    }

    // LOAD WORLD

    $('load-world').onclick = () => {
        $('world-file').click();
    };

    $('world-file').onchange = async () => {
        const file = $('world-file').files[0];

        if (!file) return;

        try {
            if (file.size > 2000000) {
                throw new Error('World file is too large');
            }

            const data = JSON.parse(await file.text());

            importWorld(data);
            autosaveWorld();

        } catch (error) {
            status('Load failed: ' + error.message);
        }

        $('world-file').value = '';
    };

    $('save-world').onclick = saveWorld;

    // NEW WORLD

    $('new-world').onclick = () => {
        if (!confirm('Create a new empty world?')) return;

        remember();
        reset();
        clearObjects();
        setPaused(true);

        status('New world created');

        autosaveWorld();
    };

    // AUTOSAVE

    function autosaveWorld() {
        if (!$('autosave').checked) return;

        try {
            localStorage.setItem(
                SAVE_KEY,
                JSON.stringify(exportWorld())
            );

            status(
                'Autosaved at ' +
                new Date().toLocaleTimeString()
            );

        } catch {
            status('Autosave unavailable');
        }
    }

    function restoreAutosave() {
        try {
            $('autosave').checked =
                localStorage.getItem(PREF_KEY) !== 'off';

            if (!$('autosave').checked) return;

            const saved = localStorage.getItem(SAVE_KEY);

            if (!saved) return;

            importWorld(JSON.parse(saved), false);

            status('Previous world recovered');

        } catch {
            status('Unable to recover previous world');
        }
    }

    $('autosave').onchange = () => {
        try {
            localStorage.setItem(
                PREF_KEY,
                $('autosave').checked ? 'on' : 'off'
            );

            if ($('autosave').checked) {
                autosaveWorld();
            } else {
                localStorage.removeItem(SAVE_KEY);
                status('Autosave disabled');
            }

        } catch {
            status('Browser storage unavailable');
        }
    };

    setInterval(autosaveWorld, 5000);

    window.addEventListener('pagehide', autosaveWorld);

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) autosaveWorld();
    });

    // CONSTRUCTION GRID

    $('grid-spacing').oninput = () => {
        $('grid-spacing-value').textContent =
            $('grid-spacing').value;
    };

    Events.on(render, 'afterRender', () => {
        if (!$('grid-toggle').checked) return;

        const ctx = render.context;
        const spacing = Number($('grid-spacing').value);

        Render.startViewTransform(render);

        ctx.save();

        ctx.strokeStyle = '#00FFFF';
        ctx.globalAlpha = 0.15;
        ctx.lineWidth = 1;

        ctx.beginPath();

        for (let x = 0; x <= WIDTH; x += spacing) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, HEIGHT);
        }

        for (let y = 0; y <= HEIGHT; y += spacing) {
            ctx.moveTo(0, y);
            ctx.lineTo(WIDTH, y);
        }

        ctx.stroke();
        ctx.restore();

        Render.endViewTransform(render);
    });

    // SCREENSHOT EXPORT

    $('screenshot').onclick = () => {
        render.canvas.toBlob(blob => {
            if (!blob) {
                status('Screenshot failed');
                return;
            }

            download(
                blob,
                'RoLi-Physics-' + timestamp() + '.png'
            );

            status('Screenshot exported');

        }, 'image/png');
    };

    // FULLSCREEN

    async function toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else if ($('world').requestFullscreen) {
                await $('world').requestFullscreen();
            } else {
                status('Fullscreen is not supported');
            }

        } catch {
            status('Fullscreen unavailable');
        }
    }

    $('fullscreen').onclick = toggleFullscreen;

    // WORLD MANAGEMENT SHORTCUTS

    document.addEventListener('keydown', e => {
        const key = e.key.toLowerCase();
        const mod = e.metaKey || e.ctrlKey;

        if (mod && key === 's') {
            e.preventDefault();
            saveWorld();
            return;
        }

        if (mod && key === 'o') {
            e.preventDefault();
            $('world-file').click();
            return;
        }

        if (
            mod ||
            e.altKey ||
            e.repeat ||
            e.target.closest(
                'input,textarea,select,[contenteditable]'
            )
        ) return;

        if (key === 'f') {
            e.preventDefault();
            toggleFullscreen();
        }

        if (key === 'g') {
            e.preventDefault();

            const control = e.shiftKey
                ? $('snap-toggle')
                : $('grid-toggle');

            control.checked = !control.checked;
        }
    });


    // INITIALIZE PHYSICS SANDBOX

reset();
restoreAutosave();
historyButtons();

Render.run(render);
Runner.run(runner, engine);

})();