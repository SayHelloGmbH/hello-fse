/**
 * Makes the height of the masthead available to CSS as --c-masthead--height (on <html>).
 *
 * A ResizeObserver keeps it up to date whenever the masthead changes size, whatever
 * the cause: the viewport, web fonts which load after this script runs, images, or
 * content which other scripts add. It also reports the size as soon as it starts.
 */
const masthead = document.querySelector('.c-masthead');

if (masthead) {
	new window.ResizeObserver(([entry]) => {
		// The border box, like offsetHeight (borderBoxSize is missing before Safari 15.4)
		const height = entry.borderBoxSize?.[0]?.blockSize ?? masthead.offsetHeight;
		document.documentElement.style.setProperty('--c-masthead--height', `${height}px`);
	}).observe(masthead);
}
