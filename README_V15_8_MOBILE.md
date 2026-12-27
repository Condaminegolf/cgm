# Version 15.8 — iPhone player layout

Upload every website file in the combined update ZIP to the root of the cgm repository, replacing matching files. It includes the Version 15.7 Chinchilla map upgrade as well as the new mobile shell. No Supabase changes.

The menu stays in a compact sticky header. The drawer has safe-area padding, a backdrop, a close button, an active-course indicator, keyboard focus management, and scroll-position restoration. Both themes remain available. The first hole/GPS toolbar uses a two-column layout on narrow phones.

Testing: browser layout harness used actual HTML/CSS and new menu JS at 320, 375, 390, 430, 844 and 1280 px, both themes, all three courses. External GPS/maps/database scripts disabled in harness. Verify on a physical iPhone in Safari and standalone home-screen mode, including drawer close, course switching and zoom.
