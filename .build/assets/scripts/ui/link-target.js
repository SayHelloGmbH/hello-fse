/**
 * Opens external links in a new tab: sets target="_blank" and rel="noopener"
 * on links to other websites which don't already have a target.
 *
 * @see https://github.com/SayHelloGmbH/npmjs-maybe-set-link-target
 */
import { maybeSetLinkTarget } from '@sayhellogmbh/maybe-set-link-target';

const links = document.querySelectorAll('a');
maybeSetLinkTarget(links);
