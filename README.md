# Hello FSE

Hello FSE is a starting point for development of a professional WordPress Theme, which uses NPM build processes for assets (JavaScript and CSS)
as well as an object-oriented approach to PHP development with autoloading and a quality control process which uses [PHPStan](https://phpstan.org/)
to ensure that there is no dirty code.

## Development Practices

### Object-oriented PHP

This theme follows modern PHP practices to keep the codebase maintainable, testable and easy to understand.

- **Autoloading & class layout**: PHP source lives under `src/`. This theme uses a custom autoloader registered in `functions.php` via `spl_autoload_register`, not Composer's generated autoloader. The autoloader maps the `SayHello\\Theme\\` namespace prefix to the `src/` directory (see `functions.php` for the implementation). Classes are organised by feature and responsibility (for example, see [src/Controller/Assets.php](src/Controller/Assets.php), [src/Controller/BlockEditor.php](src/Controller/BlockEditor.php) and other files under [src/Controller/](src/Controller/)). Each class has a focused responsibility (assets registration, block setup, general hooks, etc.) and typically exposes a small public API such as a `register()` or `run()` method, or registers its WordPress hooks in the constructor. This reduces global functions and makes individual classes easy to unit-test.

- **Namespaces & file structure**: Class namespaces follow a PSR-4-style layout so that namespaces correspond to file paths under `src/` (for example, `\SayHello\Theme\Controller\Assets` → `src/Controller/Assets.php`). The active autoloader in `functions.php` performs this mapping at runtime. The theme's entry point (`functions.php`) also instantiates key controller classes (for example, `Controller\Assets`, `Controller\BlockEditor`, `Controller\General`, `Controller\Language`, `Controller\Navigation`) and calls their `run()` methods to register hooks and filters. If you prefer to use Composer for autoloading instead, you can configure `composer.json` and enable Composer autoload instead.

- **Why `run()` instead of registering hooks in the constructor**: The project intentionally separates object construction from WordPress hook registration. The pattern used here is:
	- The **constructor** initialises the object's internal state and dependencies but does not call `add_action()`/`add_filter()`.
	- The public **`run()`** (or `register()`) method is called from the procedural entrypoint (`functions.php`) to actually register hooks and start the object's behaviour.

	Benefits of this approach:
	- **Predictable side-effects:** Instantiation is free of global side-effects, making object creation safe in contexts where WordPress functions may not be available (for example, during static analysis, unit tests, or certain bootstrap phases).
	- **Control over timing and order:** Calling `run()` from the entrypoint ensures hooks are registered at the intended point in the bootstrap sequence and allows explicit ordering when multiple controllers must register in a specific sequence.
	- **Easier testing:** Tests can instantiate classes without triggering hooks; tests then call `run()` only when they need to exercise hook behaviour, or they can assert internal state without interacting with the global WP hooks API.
	- **Dependency injection & composition:** Separating construction from registration makes it simpler to pass mocked dependencies into constructors and to compose objects before they attach to WordPress.
	- **Clear lifecycle:** The `new` + `run()` pattern documents the lifecycle explicitly in `functions.php`, improving readability: you can see which objects are created and when they begin participating in the WordPress hook system.

	See `functions.php` for the exact usage where controller instances are created and `run()` is called.

- **Coding standards and static analysis**:
	- **PHPCS**: A `phpcs.xml` configuration enforces coding style and best practices. Run PHPCS (or your project's composer script) before committing to catch style issues early.
	- **EditorConfig**: Use an `.editorconfig` file (editor support required) to maintain consistent indentation, line endings and file encoding across contributors.
	- **PHPStan**: Static analysis is configured via `phpstan.neon` to detect type and API issues before runtime; running `vendor/bin/phpstan analyse` (after `composer install`) helps catch bugs early.

These tools complement each other: EditorConfig keeps files consistent, PHPCS enforces style and basic correctness, and PHPStan provides deeper static analysis. See `phpcs.xml` and `phpstan.neon` for the exact rules used in this project.

### Asset generation - JavaScript and CSS

**Front-end asset workflow**: JavaScript and SCSS sources live in `.build/assets/` and in block-specific `assets/src/` folders under `src/Blocks/`. Compiled files are written to `assets/` and to each block's `assets/dist/` folder, and are committed to the repository.

JavaScript is bundled by `@wordpress/scripts` (Webpack) using `webpack.config.js`. CSS and SVG are handled by Gulp using `gulpfile.mjs`, with task implementations in `.build/gulp/`.

- Commands (see `package.json`):
	- `npm run build` — builds JavaScript, CSS and SVG once.
	- `npm start` — builds, then watches JavaScript (Webpack) and CSS/SVG (Gulp) in parallel. Both watchers use polling for reliable watching on network volumes.
	- `npm run build:js`, `npm run build:css`, `npm run build:svg` — build one asset type.
	- `npm run lint:js`, `npm run lint:css` — lint the sources using the `@wordpress/scripts` defaults.
	- `npm run version:blocks` — updates the version in the `block.json` of every custom block (see _Block versions_ below). Add `-- --dry-run` to only show what would change.

- Scripts (`webpack.config.js`):
	- Each folder in `.build/assets/scripts/` which contains an `index.js` becomes its own bundle, e.g. `ui/index.js` → `assets/scripts/ui.js`.
	- Each folder in `src/Blocks/{Block}/assets/src/scripts/` which contains an `index.js` becomes `src/Blocks/{Block}/assets/dist/scripts/{folder}.js`.
	- The `@wordpress/scripts` default configuration provides Babel, SCSS imports and the `DependencyExtractionWebpackPlugin`, which externalises WordPress packages (and `jquery`) and writes a `{name}.asset.php` file next to each bundle. The PHP enqueue logic reads the dependencies and version from this file.
	- Scripts are always built in production mode (minified), including in watch mode.

- Global styles (`.build/gulp/task-styles.mjs`):
	- Compiles `.build/assets/styles/**/*.scss` (partials starting with `_` are skipped), runs `autoprefixer`, writes unminified CSS to `assets/styles/`, then minifies with `clean-css` and writes `.min.css` alongside it. The subfolder structure (e.g. `blocks/core/`) is preserved.
	- `admin-editor.css` is scoped to `.editor-styles-wrapper` using `gulp-editor-styles`.

- Block styles (`.build/gulp/task-block-styles.mjs`):
	- Compiles `src/Blocks/{Block}/assets/src/styles/**/*.scss` and writes both normal and `.min.css` files to `src/Blocks/{Block}/assets/dist/styles/`.

- SVG optimisation (`.build/gulp/task-svg.mjs`):
	- Minifies `.svg` files in `assets/` (skips already-minified `*.min.svg`) and writes `*.min.svg` next to the originals.

- Block versions (`.build/scripts/block-versions.js`):
	- WordPress uses the `version` in a block's `block.json` to cache-bust the block's CSS and JavaScript. The script sets it to the time of the block's last change, in the format `yyyymmddhhmmss` (local time).
	- If the block has uncommitted files, the newest modification time among them is used. Otherwise, the time of the last commit which changed the block is used. `block.json` itself is ignored in both cases, so running the script again gives the same result.
	- It runs automatically at the end of the block styles task (Gulp) and after each successful build of the block scripts (Webpack), including in watch mode. Saving only a `block.json` doesn't trigger it, so a version edited by hand stays as it is until the next change to the block.
	- Without a `src/Blocks/` folder, the script does nothing.

### Conventions in the styles

- **Pixels to rem**: convert with native CSS, e.g. `calc(85rem / 16)` for 85px (1rem is 16px). Keep the pixel value in a comment if it helps. Sass simplifies the calculation in normal properties (`5.3125rem`); in custom properties (`--foo: …`) it is left as it is and the browser works it out.
- **Fallbacks in `var()`**: use `0px` rather than a unitless `0`, e.g. `var(--wp-admin--admin-bar--height, 0px)`. A unitless `0` is invalid in `calc()` sums, and a fallback which is valid on its own today may end up in a `calc()` later.
- **Build contexts**: `ui.scss` (frontend) and `admin-editor.scss` (Block and Site Editors) are compiled from the same partials. Wrap rules which belong in only one of them in `@include context.view { … }` or `@include context.edit { … }` (see `.build/assets/styles/10-tools/mixins/_context.scss`). For example, the mobile menu (`.c-mobilemenu`) is only styled in the frontend: in the editors it is shown in place, so that its content can be edited.
- **Masthead height**: `--c-masthead--height` is the measured height of the masthead (`.c-masthead`). It is set on `<html>` by `.build/assets/scripts/ui/masthead.js`, which uses a `ResizeObserver`, so the value follows every change in the size of the masthead: the viewport, web fonts which load later, images, or content added by other scripts. Use it for anything which must line up with the fixed masthead, e.g. `top: var(--c-masthead--height, 0px)`. Don't declare it in the stylesheets: a value on `body` or any other element would override the measured value for everything inside it. It is not available in the editors, where `ui.js` isn't loaded.

### Enqueuing the assets

Assets (JavsScript and CSS) get enqueued in three places. 

#### Frontend

Use `wp_enqueue_style` or `wp_enqueue_script` on the `wp_enqueue_scripts` hook. The non-minified version of CSS is usually loaded if `wp_get_environment_type()` is `develop`. JS is always minified. This is also the place to enqueue WOFF2 files and all other frontend CSS. This function is currently in the [_Assets_ Controller](https://github.com/SayHelloGmbH/hello-fse/blob/main/src/Controller/Assets.php).

#### WordPress Admin

Use `wp_enqueue_style` or `wp_enqueue_script` on the `admin_enqueue_scripts` hook. This hook passes a parameter `$hook_suffix` if you need to do any conditional loading.

#### Block Editor and Site Editor. 

Use `wp_enqueue_style` or `wp_enqueue_script` on the `enqueue_block_assets` hook. 

Using this hook will enqueue the asset file in the frontend, WordPress Admin _and_ the Block Editor. If you only want the asset to load in the Block and Site Editors, use `if(!is_admin()){ … }` to bail early in the called function.

##### enqueue_block_editor_assets

This action is specifically for adding styles and scripts that impact the editor **interface** (e.g., the Block Sidebar or Toolbar). For styling editor **content**, use `enqueue_block_assets`.

### Editor controls in theme.json

Most of the design controls that the Block Editor and Site Editor normally offer to editors are **turned off** in `theme.json`. This keeps the design in the hands of the theme's developers. Editors can't set their own colours, font sizes, spacing or borders that later have to be tracked down and cleaned up. Styling belongs in the theme's SCSS and in the `styles` section of `theme.json`.

The following are disabled under `settings`:

- **`appearanceTools`** is set to `false`, so WordPress does not switch on its bundle of border, spacing, dimension and typography controls automatically.
- **Background**: background images, background size and gradients.
- **Border**: colour, radius, style and width.
- **Color**: background, button, caption, heading, link and text colours, as well as custom colours, gradients and duotones.
- **Dimensions**: aspect ratio, height, min-height, min-width and width.
- **Layout**: `allowEditing` and `allowCustomContentAndWideSize`, so editors can't change a block's layout or the content and wide widths.
- **Position**: fixed and sticky positioning.
- **Shadow**: WordPress's default shadow presets.
- **Spacing**: block gap, margin, padding and custom spacing sizes.
- **Typography**: custom font sizes, drop caps, font style, font weight, letter spacing, line height, text alignment, text columns, text decoration, text indent, text transform and writing mode.

Some blocks have their own supports that are also turned off under `settings.blocks`, for example the border radius and width on `core/button` and the border controls on `core/pullquote`.

The theme's presets are still defined: the colour palette, spacing sizes, font families and font sizes (with `fluid` typography). They are available as CSS custom properties (e.g. `var(--wp--preset--color--primary)`) for use in SCSS and in `styles`, even though the matching editor controls are hidden.

To make a control available again, set its value to `true`. You can do this for the whole site under `settings`, or for a single block under `settings.blocks.{block-name}`. Enabling a control for one block is usually the better choice, because it keeps the rest of the editor restricted.

## Author

[Say Hello GmbH](https://sayhello.ch/) in Spiez, Switzerland. Specifically Mark Howells-Mead since 2024.

## License

This theme is licensed under the GNU General Public License version 2 (GPLv2).

Summary of key points:

- **Freedom to use:** You may use the theme for any purpose.
- **Freedom to study and modify:** You may inspect and modify the source code to suit your needs.
- **Freedom to redistribute:** You may redistribute the theme or modified versions, but any distributed copies or derivatives must also be licensed under the GPL (copyleft requirement).
- **No warranty:** The theme is provided "as-is", without any warranty. The authors are not liable for damages arising from its use.

For the full license text see the GNU website:
https://www.gnu.org/licenses/old-licenses/gpl-2.0.html
