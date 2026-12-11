/**
 * Circular reveal View Transition helper.
 *
 * Problem: if individual elements have CSS `transition` properties (e.g.
 * `transition: background-color 0.3s`), they start animating their own color
 * change the moment the DOM mutates inside the `startViewTransition` callback.
 * The API then captures a "new" snapshot that is *partially mid-transition*,
 * so the circle reveal only covers the elements that already changed — not the
 * full page.
 *
 * Fix: add the `no-transition` class to <html> before mutating the DOM.
 * This forces all elements to snap instantly to their new values, giving the
 * API a clean fully-updated snapshot. After `.finished`, we remove the class
 * so normal hover/focus transitions resume.
 *
 * Concurrency: calling `document.startViewTransition()` while another View
 * Transition is still running makes the browser skip the new one ("Skipped
 * ViewTransition due to another transition starting") and drop its update
 * callback — so the theme change would silently not apply. To avoid that we
 * serialize reveals: while one is animating, the latest request is queued and
 * started only once the browser is free again.
 */

type ViewTransitionLike = {
    finished: Promise<void>;
    ready?: Promise<void>;
    updateCallbackDone?: Promise<void>;
    skipTransition?: () => void;
};

type ViewTransitionDocument = Document & {
    startViewTransition?: (
        callback: () => void | Promise<void>
    ) => ViewTransitionLike;
};

let activeReveal: ViewTransitionLike | null = null;
let pendingReveal: (() => void) | null = null;

/**
 * Starts a single circular reveal and wires up its cleanup. Assumes the caller
 * already verified that neither a reveal nor a fallback is in flight.
 */
function runReveal(
    x: number,
    y: number,
    maxRadius: number,
    domMutation: () => void
): void {
    const root = document.documentElement;

    root.style.setProperty('--vt-x', `${x}px`);
    root.style.setProperty('--vt-y', `${y}px`);
    root.style.setProperty('--vt-r', `${maxRadius}px`);

    root.dataset.themeTransition = 'true';

    const startViewTransition = (document as ViewTransitionDocument)
        .startViewTransition;

    if (!startViewTransition) {
        // Defensive: the capability check passed but the method vanished.
        domMutation();
        delete root.dataset.themeTransition;
        return;
    }

    let vt: ViewTransitionLike;
    try {
        vt = startViewTransition.call(document, () => {
            // Disable per-element CSS transitions so every element snaps to its new
            // value immediately — giving the API a clean, fully-updated "after" snapshot.
            root.classList.add('no-transition');
            domMutation();
        });
    } catch {
        // Some engines expose the method but reject it in edge cases. Apply the
        // change directly so the theme still updates without a transition.
        root.classList.add('no-transition');
        domMutation();
        root.classList.remove('no-transition');
        delete root.dataset.themeTransition;
        return;
    }

    activeReveal = vt;

    const cleanup = () => {
        root.classList.remove('no-transition');
        delete root.dataset.themeTransition;
        if (activeReveal === vt) {
            activeReveal = null;
        }

        // Drain the latest queued reveal now that the browser is free again.
        // This guarantees two View Transitions are never in flight at once.
        const next = pendingReveal;
        pendingReveal = null;
        if (next) {
            next();
        }
    };

    // Re-enable element transitions after the circle animation completes.
    vt.finished.catch(() => undefined).finally(cleanup);
}

export function startCircularReveal(
    e: { clientX: number; clientY: number },
    domMutation: () => void
): void {
    if (typeof document === 'undefined') {
        domMutation();
        return;
    }

    const root = document.documentElement;

    // Firefox and older mobile WebViews do not expose View Transitions. Keep
    // the same duration and colour interpolation there instead of silently
    // changing the entire page in one frame.
    if (!('startViewTransition' in document)) {
        root.classList.add('theme-transition-fallback');
        domMutation();
        window.setTimeout(() => root.classList.remove('theme-transition-fallback'), 560);
        return;
    }

    const start = () => {
        const x = e.clientX;
        const y = e.clientY;
        const maxRadius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
        );
        runReveal(x, y, maxRadius, domMutation);
    };

    // A reveal is already animating: store this request (latest wins) and let
    // the running transition drain it when it finishes. Starting a second
    // View Transition now would be skipped by the browser.
    if (activeReveal) {
        pendingReveal = start;
        return;
    }

    start();
}
