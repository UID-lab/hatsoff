-- 0004_privacy_policy.sql
-- A Privacy Policy page (the chat assistant collects email addresses and phone numbers),
-- linked from the chat, the Policies menu in the top bar, the footer and the sitemap.
-- Only added where it isn't there yet: a page, link or setting that exists is left alone.
-- Like the seed, this starting content isn't recorded as an edit in the change history.
-- The wording is a starting point: have it checked, then change it under Pages → privacy-policy.
SET LOCAL hatsoff.skip_history = 'on';

INSERT INTO pages (slug, title, subtitle, meta_description, banner_image_url, banner_image_alt)
VALUES ('privacy-policy', 'Privacy Policy', 'How we handle your personal data',
        'How HATSOFF Helicopter Training Pvt. Ltd. collects, uses and protects personal data on this website, including the chat assistant.',
        '/media/images/Innerpage11.jpg', 'Helicopter banner')
ON CONFLICT (slug) DO NOTHING;

-- Its text, only when the page has none (a page someone already wrote is kept as it is).
INSERT INTO page_sections (page_id, section_type, heading, subheading, body, sort_order)
SELECT p.id, 'text', v.heading, v.subheading, v.body, v.ord
  FROM pages p
  CROSS JOIN (VALUES
   ('PRIVACY POLICY', 'Last updated: 30 November 2026',
    'This policy explains how **HATSOFF Helicopter Training Pvt. Ltd.** ("HATSOFF", "we"), Bengaluru, India, collects and uses personal data when you use this website, including the chat assistant (the helicopter button at the bottom of every page).', 10),
   ('What we collect', NULL,
    '- **When you use the chat assistant:** your email address and phone number, your questions and how the chat answered them, and the page where you started the chat.
- **When you contact us** by email or phone: what you choose to tell us.
- **When you visit any page:** our server records technical details to keep the website secure, such as your IP address, the page you opened and your browser type.', 20),
   ('How we use it', NULL,
    'We use your details to answer your questions, to contact you about the training you asked about, and to keep the website secure, for example to stop spam and misuse. We don''t sell your personal data, and we don''t use it for advertising.', 30),
   ('Who can see it', NULL,
    'Only authorised HATSOFF staff, through our password-protected admin system. The companies that host our website and send our emails handle the data on our behalf, only to provide those services. We share personal data with anyone else only when the law requires it.', 40),
   ('How long we keep it', NULL,
    'We keep the details from the chat while we deal with your enquiry, and delete them when we no longer need them. You can ask us to delete them at any time: email [contactus@hatsoff-training.com](mailto:contactus@hatsoff-training.com).', 50),
   ('Cookies and your browser', NULL,
    'We don''t use advertising or analytics cookies, and we don''t follow you across other websites.

The chat assistant keeps a token and your email address in your browser for 30 days, so you aren''t asked for your details again, and keeps the conversation until you close the browser tab. The **Start over** button in the chat removes them, and so does clearing your browser''s data for this website.

Our [Route Map](/route-map) page shows a map from Google Maps. When it loads, Google receives your IP address and may set cookies, as described in [Google''s privacy policy](https://policies.google.com/privacy).', 60),
   ('Your choices and rights', NULL,
    'Using the chat is up to you: you can also call or email us instead.

You can ask us which personal data we hold about you, and ask us to correct or delete it. Email [contactus@hatsoff-training.com](mailto:contactus@hatsoff-training.com) or use the details on our [Contact Us](/contact-us) page.', 70),
   ('Security', NULL,
    'We protect your data: our website uses an encrypted connection (HTTPS), and chat enquiries are stored in our own database, where only staff with an admin login can see them.', 80),
   ('Changes to this policy', NULL,
    'We may update this policy when our website or the law changes. The date at the top shows when it last changed.', 90)
  ) AS v(heading, subheading, body, ord)
 WHERE p.slug = 'privacy-policy'
   AND NOT EXISTS (SELECT 1 FROM page_sections s WHERE s.page_id = p.id);

-- Links: under "Policies" in the top bar (the footer shows that menu's links too), and on
-- the Sitemap page.
INSERT INTO nav_links (menu, parent_id, label, url, sort_order)
SELECT 'top', p.id, 'Privacy Policy', '/privacy-policy', 30
  FROM nav_links p
 WHERE p.menu = 'top' AND p.parent_id IS NULL AND lower(p.label) = 'policies'
   AND NOT EXISTS (SELECT 1 FROM nav_links n WHERE n.menu = 'top' AND n.url = '/privacy-policy')
 LIMIT 1;
INSERT INTO nav_links (menu, label, url, sort_order)
SELECT 'sitemap', 'Privacy Policy', '/privacy-policy', 155
 WHERE NOT EXISTS (SELECT 1 FROM nav_links WHERE menu = 'sitemap' AND url = '/privacy-policy');

-- The chat links to it under its privacy note (Site settings).
INSERT INTO site_settings (key, value, description) VALUES
 ('chat_privacy_url',     '/privacy-policy', 'Link shown under the chat''s privacy note (empty = no link)'),
 ('chat_privacy_label',   'Read our privacy policy', 'Text of that link')
ON CONFLICT (key) DO NOTHING;

RESET hatsoff.skip_history;
