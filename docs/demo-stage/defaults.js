/* dsh-composer-snippets · README demo — built-in stage defaults
 *
 * The app viewport is the same 1440×900 the product is designed at; the stage
 * places it as a 1240×775 window (16:10) on the 1920×1080 film. Everything is
 * laid out from these numbers, so the camera maths stays exact.
 */
window.STAGE_DEFAULTS = {
  viewport: { w: 1440, h: 900 },

  /* Window layout on the 1920×1080 stage. */
  window: { width: 1240, left: 444, centerY: 540 },

  /* Keeps the left caption rail clear: the window's stage-space left edge is
   * clamped to never cross this x. */
  railGuard: 404,
};
