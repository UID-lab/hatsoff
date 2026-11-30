-- =====================================================================
-- HATSOFF website content seed.
-- Content extracted from https://www.hatsoff-training.com (all pages).
-- Rows with is_active = false reproduce content that the original site
-- kept in its HTML but hid (commented out / display:none). Flip
-- is_active to true to show them.
-- Safe to re-run: it empties the content tables first.
-- =====================================================================

BEGIN;

-- Loading the original content is not an "edit": don't record it in change_history.
SET LOCAL hatsoff.skip_history = 'on';

TRUNCATE section_items, page_sections, pages, nav_links, home_highlights,
         news_items, contact_details, site_settings, chat_suggestions RESTART IDENTITY CASCADE;

-- ---------------------------------------------------------------------
-- Site settings
-- ---------------------------------------------------------------------
INSERT INTO site_settings (key, value, description) VALUES
 ('site_name',            'Hatsoff Helicopter Training PVT.LTD.', 'Browser tab title suffix and default page title'),
 ('default_meta_description', 'HATSOFF Helicopter Training Pvt. Ltd., Bangalore – a HAL-CAE joint venture offering Level D full-mission simulator training for helicopter pilots.', 'Fallback search-engine description'),
 ('logo_url',             '/media/images/logo.jpg',               'Header logo image'),
 ('logo_alt',             'HATSOFF Helicopter Training Pvt. Ltd. – A HAL-CAE Joint Venture', 'Header logo alt text'),
 ('footer_copyright',     'Copyright 2010-2011 Hatsoff Helicopter Training Pvt. Ltd. All Rights Reserved.', 'Footer copyright line'),
 ('footer_credit_text',   'Design and Developed by',              'Footer credit prefix (leave empty to hide the credit)'),
 ('footer_credit_label',  'TechTrend',                            'Footer credit link text'),
 ('footer_credit_url',    'http://www.techtrendsolutions.com/',   'Footer credit link'),
 ('news_ticker_enabled',  'false',                                'true = show the scrolling press/news box in the left column (hidden on the original site)'),
 ('news_ticker_title',    'NEWS',                                 'Heading of the news box'),
 ('job_ad_enabled',       'false',                                'true = show the job advertisement image in the left column (hidden on the original site)'),
 ('job_ad_image_url',     '/media/images/job-ad.jpg',             'Job advertisement image'),
 ('job_ad_image_alt',     'Hatsoff Helicopter Training - Job Advertisement', 'Job advertisement alt text'),
 ('job_ad_link_url',      'mailto:contactus@hatsoff-training.com?subject=Job%20Inquiry%20-%20Facility%20Management%20Services', 'Where the job advertisement links to'),
 ('header_cta_label',     'Book Your Training',                   'Button at the right of the main menu (leave empty to hide)'),
 ('header_cta_url',       '/contact-us',                          'Where the header button links to'),
 ('breadcrumb_home_label','Home',                                 'First link of the breadcrumb on inner pages'),
 ('footer_about',         'The Helicopter Academy to Train by Simulation of Flying (HATSOFF) is a joint venture of Hindustan Aeronautics Limited (HAL) of India and CAE of Canada.', 'Short text under the logo in the footer'),
 ('footer_training_title','Training Courses',                     'Footer column heading for the training links'),
 ('footer_resources_title','Resources',                           'Footer column heading for brochure / gallery links'),
 ('footer_contact_title', 'Contact Us',                           'Footer column heading for the contact details'),
 ('contact_phone_title',  'Phone',                                'Heading of the phone directory on the Contact Us page'),
 -- Chat assistant (the helicopter button)
 ('chat_enabled',         'true',                                 'true = show the chat assistant (the helicopter button) on every page'),
 ('chat_bot_name',        'HATSOFF Assistant',                    'Name at the top of the chat'),
 ('chat_launcher_label',  'Ask us',                               'Text next to the helicopter button on larger screens (leave empty for the button only)'),
 ('chat_greeting',        'Hello! I''m the HATSOFF assistant. I can tell you about our training courses, simulators, facilities and more.', 'First message of the chat'),
 ('chat_ask_email',       'To get started, what''s your email address?', 'Asks for the visitor''s email address'),
 ('chat_ask_phone',       'Thank you! And your phone number, so our team can reach you?', 'Asks for the phone number'),
 ('chat_privacy_note',    'We use your email address and phone number only to answer your questions about HATSOFF training.', 'Small print under the email question'),
 ('chat_ask_help',        'How can I help you today?',            'Shown with the suggestion buttons once the visitor has left their details'),
 ('chat_no_answer',       'I couldn''t find that on our website, so I''ve passed your question to our team. They''ll reply to {email}.', 'When nothing on the website matches. {email} becomes the visitor''s email address'),
 ('chat_handoff',         'Our team will get in touch with you at {email} with the details.', 'When a visitor asks about prices, bookings or to talk to someone. {email} becomes their email address'),
 ('chat_privacy_url',     '/privacy-policy', 'Link shown under the chat''s privacy note (empty = no link)'),
 ('chat_privacy_label',   'Read our privacy policy', 'Text of that link');

-- ---------------------------------------------------------------------
-- Navigation
-- ---------------------------------------------------------------------
-- Top header row
INSERT INTO nav_links (menu, label, url, open_in_new_tab, sort_order) VALUES
 ('top', 'Home',           '/',                            false, 10),
 ('top', 'What''s New',      '/whats-new',                   false, 20),
 ('top', 'Testimonials',   NULL,                           false, 30),
 ('top', 'Policies',       NULL,                           false, 40),
 ('top', 'Annual Returns', '/media/pdf/Form MGT-7 C.pdf',  true,  50),
 ('top', 'Route Map',      '/route-map',                   false, 60),
 ('top', 'Contact Us',     '/contact-us',                  false, 70);

INSERT INTO nav_links (menu, parent_id, label, url, open_in_new_tab, sort_order)
SELECT 'top', p.id, v.label, v.url, true, v.ord
FROM nav_links p
JOIN (VALUES
  ('Testimonials', 'Testimonial 1',          '/media/pdf/Testimonials.pdf',            10),
  ('Testimonials', 'Testimonial 2',          '/media/pdf/Testimonial Amendment.pdf',   20),
  ('Policies',     'Vigil Mechanism Policy', '/media/pdf/Vigil Mechanism Policy.pdf',  10),
  ('Policies',     'CSR Policy',             '/media/pdf/CSR Policy-n.pdf',            20)
) AS v(parent, label, url, ord) ON p.label = v.parent AND p.menu = 'top';

-- The privacy policy is a page of this site (same tab). The footer shows it too.
INSERT INTO nav_links (menu, parent_id, label, url, sort_order)
SELECT 'top', id, 'Privacy Policy', '/privacy-policy', 30 FROM nav_links WHERE menu = 'top' AND label = 'Policies';

-- Hidden on the original site (commented out): annual return 2018
INSERT INTO nav_links (menu, parent_id, label, url, open_in_new_tab, sort_order, is_active)
SELECT 'top', id, '2018', '/media/pdf/ANNUAL_RETURN_2018.pdf', true, 10, false
FROM nav_links WHERE menu = 'top' AND label = 'Annual Returns';

-- Main header row
INSERT INTO nav_links (menu, label, url, sort_order) VALUES
 ('main', 'About Us',              NULL,                     10),
 ('main', 'Facilities',            '/facilities',            20),
 ('main', 'Training Courses',      NULL,                     30),
 ('main', 'Certification',         NULL,                     40),
 ('main', 'Training Technologies', '/training-technologies', 50),
 ('main', 'Our Customers',         '/our-customers',         60),
 ('main', 'Accommodation',         '/accommodation',         70);

INSERT INTO nav_links (menu, parent_id, label, url, sort_order)
SELECT 'main', p.id, v.label, v.url, v.ord
FROM nav_links p
JOIN (VALUES
  ('About Us',         'Promoters',                   '/promoters',                10),
  ('About Us',         'Board of Directors',          '/board-of-directors',       20),
  ('Training Courses', 'Ground Training',             '/ground-training',          10),
  ('Training Courses', 'Flying Training',             '/flying-training',          20),
  ('Training Courses', 'Operational Training',        '/operational-training',     30),
  ('Training Courses', 'Weapon and Tactical Training','/weapon-tactical-training', 40),
  ('Certification',    'Device Certificate',          '/certification',            10),
  ('Certification',    'DGCA Certificate',            '/dgca',                     20),
  ('Certification',    'EASA Certificate',            '/easa',                     30)
) AS v(parent, label, url, ord) ON p.label = v.parent AND p.menu = 'main';

-- Left-column green buttons
INSERT INTO nav_links (menu, label, url, sort_order) VALUES
 ('sidebar', 'Download Brochure',  NULL,             10),
 ('sidebar', 'Video Gallery',      '/video-gallery', 20),
 ('sidebar', 'Photo Gallery',      '/photo-gallery', 30),
 ('sidebar', 'Book Your Training', '/contact-us',    40);

INSERT INTO nav_links (menu, parent_id, label, url, open_in_new_tab, sort_order)
SELECT 'sidebar', p.id, v.label, v.url, true, v.ord
FROM nav_links p
JOIN (VALUES
  ('Brochure',               '/media/pdf/brochure_hatsoff.pdf',        10),
  ('Vigil Mechanism Policy', '/media/pdf/Vigil Mechanism Policy.pdf',  20)
) AS v(label, url, ord) ON p.menu = 'sidebar' AND p.label = 'Download Brochure';

-- Footer
INSERT INTO nav_links (menu, label, url, sort_order) VALUES
 ('footer', 'Sitemap', '/sitemap', 10);

-- Tab strips shown under page banners
INSERT INTO nav_links (menu, label, url, sort_order) VALUES
 ('subnav_training', 'Ground Training',                '/ground-training',          10),
 ('subnav_training', 'Flying Training',                '/flying-training',          20),
 ('subnav_training', 'Operational Training',           '/operational-training',     30),
 ('subnav_training', 'Weapon and Tactical Training',   '/weapon-tactical-training', 40),
 ('subnav_about',    'Promoters',                      '/promoters',                10),
 ('subnav_about',    'Board of Directors',             '/board-of-directors',       20);

-- Sitemap page
INSERT INTO nav_links (menu, label, url, open_in_new_tab, sort_order) VALUES
 ('sitemap', 'Home',                  '/',                               false, 10),
 ('sitemap', 'Whats New',             '/whats-new',                      false, 20),
 ('sitemap', 'Route Map',             '/route-map',                      false, 30),
 ('sitemap', 'Contact Us',            '/contact-us',                     false, 40),
 ('sitemap', 'About Us',              NULL,                              false, 50),
 ('sitemap', 'Facilities',            '/facilities',                     false, 60),
 ('sitemap', 'Training Courses',      NULL,                              false, 70),
 ('sitemap', 'Certification',         '/certification',                  false, 80),
 ('sitemap', 'Training Technologies', '/training-technologies',          false, 90),
 ('sitemap', 'Our Customers',         '/our-customers',                  false, 100),
 ('sitemap', 'Accommodation',         '/accommodation',                  false, 110),
 ('sitemap', 'Download Brochure',     '/media/pdf/brochure_hatsoff.pdf', true,  120),
 ('sitemap', 'Video Gallery',         '/video-gallery',                  false, 130),
 ('sitemap', 'Photo Gallery',         '/photo-gallery',                  false, 140),
 ('sitemap', 'Book Your Training',    '/contact-us',                     false, 150),
 ('sitemap', 'Privacy Policy',        '/privacy-policy',                 false, 155),
 ('sitemap', 'Site Map',              '/sitemap',                        false, 160);

INSERT INTO nav_links (menu, parent_id, label, url, sort_order)
SELECT 'sitemap', p.id, v.label, v.url, v.ord
FROM nav_links p
JOIN (VALUES
  ('About Us',         'Promoters',                   '/promoters',                10),
  ('About Us',         'Bord Of Directors',           '/board-of-directors',       20),
  ('Training Courses', 'Ground Training',             '/ground-training',          10),
  ('Training Courses', 'Flying Training',             '/flying-training',          20),
  ('Training Courses', 'Operational Training',        '/operational-training',     30),
  ('Training Courses', 'Weapon and tactical Training','/weapon-tactical-training', 40)
) AS v(parent, label, url, ord) ON p.label = v.parent AND p.menu = 'sitemap';

-- ---------------------------------------------------------------------
-- Pages
-- ---------------------------------------------------------------------
INSERT INTO pages (slug, title, banner_image_url, banner_image_alt, subnav_menu) VALUES
 ('home',                     'Home',                         '/media/images/HATSOFF_STILL_10.jpg', 'HATSOFF full-mission helicopter simulator in the training hall', NULL),
 ('whats-new',                'Whats New',                    '/media/images/Innerpage8.jpg',  'Helicopter in flight', NULL),
 ('promoters',                'Promoters',                    '/media/images/Innerpage15.jpg', 'Two Dhruv helicopters on a mountain airstrip', 'subnav_about'),
 ('board-of-directors',       'Board of Directors',           '/media/images/Innerpage16.jpg', 'Helicopter banner', 'subnav_about'),
 ('facilities',               'Facilities',                   '/media/images/Innerpage17.jpg', 'HATSOFF training facility', NULL),
 ('ground-training',          'Ground Training',              '/media/images/Innerpage3.jpg',  'Helicopter training banner', 'subnav_training'),
 ('flying-training',          'Flying Training',              '/media/images/Innerpage5.jpg',  'Helicopter training banner', 'subnav_training'),
 ('operational-training',     'Operational Training',         '/media/images/Innerpage4.jpg',  'Helicopter training banner', 'subnav_training'),
 ('weapon-tactical-training', 'Weapon and Tactical Training', '/media/images/Innerpage2.jpg',  'Helicopter training banner', 'subnav_training'),
 ('certification',            'Device Certificate',           '/media/images/Innerpage12.jpg', 'Helicopter banner', NULL),
 ('dgca',                     'DGCA Certificate',             '/media/images/Innerpage9.jpg',  'Helicopter banner', NULL),
 ('easa',                     'EASA Certificate',             '/media/images/Innerpage9.jpg',  'Helicopter banner', NULL),
 ('training-technologies',    'Training Technologies',        '/media/images/Innerpage9.jpg',  'Helicopter banner', NULL),
 ('our-customers',            'Our Customers',                '/media/images/Innerpage13.jpg', 'Helicopter banner', NULL),
 ('accommodation',            'Accommodation',                '/media/images/Innerpage17.jpg', 'HATSOFF campus', NULL),
 ('route-map',                'Route Map',                    '/media/images/Innerpage5.jpg',  'Helicopter banner', NULL),
 ('contact-us',               'Contact Us',                   '/media/images/Innerpage16.jpg', 'Helicopter banner', NULL),
 ('video-gallery',            'Video Gallery',                '/media/images/Innerpage13.jpg', 'Helicopter banner', NULL),
 ('photo-gallery',            'Photo Gallery',                '/media/images/Innerpage13.jpg', 'Helicopter banner', NULL),
 ('sitemap',                  'Sitemap',                      '/media/images/Innerpage11.jpg', 'Helicopter banner', NULL),
 ('privacy-policy',           'Privacy Policy',               '/media/images/Innerpage11.jpg', 'Helicopter banner', NULL);


-- What's New -----------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, heading, subheading, body, sort_order)
SELECT id, 'text', 'WHATS NEW', 'Chief Executive Officer – Mr. Manuj Verma',
'Mr. Manuj Verma assumed charge as Chief Executive Officer of HATSOFF Helicopter Training Pvt. Ltd., Bengaluru, with effect from 01 January 2026.

He is a highly accomplished aerospace professional with over 25 years of distinguished experience at Hindustan Aeronautics Limited (HAL) in the aviation and defence sector, spanning both rotary-wing and fixed-wing platforms.

Mr. Verma brings in depth expertise in helicopter production, programme management, customer support, and technical liaison with the Indian Armed Forces. He has successfully led cross-functional teams and played a key role in the indigenous development, production, and delivery of mission-critical helicopter platforms, including the Light Combat Helicopter (LCH – LSP), Advanced Light Helicopter (ALH Mk III – MR), Cheetal, and Chetak.

His professional strengths include lifecycle management, export support, and enhancement of operational readiness of frontline aviation assets. He has also been closely associated with sustaining Russian-origin fixed-wing fleets, including Su-30 MKI and MiG-21/27 aircraft, and is well regarded for effectively bridging operational and technical interfaces between HAL and the Services at the apex level.

As CEO of HATSOFF, Mr. Verma brings a strong blend of operational insight, leadership, and strategic vision, aimed at strengthening the organisation''s role in advanced helicopter training and capability development.', 10
FROM pages WHERE slug = 'whats-new';

INSERT INTO page_sections (page_id, section_type, column_position, image_url, image_alt, sort_order)
SELECT id, 'image', 'aside', '/media/images/CEO_Photo.JPG', 'Mr. Manuj Verma, Chief Executive Officer, HATSOFF', 10
FROM pages WHERE slug = 'whats-new';

-- Promoters -------------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, heading, subheading, body, sort_order)
SELECT p.id, 'text', v.heading, v.subheading, v.body, v.ord FROM pages p, (VALUES
 (NULL, NULL,
  'The Helicopter Academy to Train by Simulation of Flying (HATSOFF) is a joint venture of Hindustan Aeronautics Limited (HAL) of India and CAE of Canada. The HATSOFF Helicopter Training Centre offers a comprehensive turnkey facility for Helicopter flight training on level D Simulator. Beginning in 2010, HATSOFF has started offering complete training solutions for the Bell 412, the Eurocopter Dauphin AS365N3 and Civil/Conventional variants of the HAL built Dhruv Advanced Light Helicopter. Military Dhruv will follow soon', 10),
 ('PROMOTERS', 'HINDUSTAN AERONAUTICS LIMITED',
  '**Hindustan Aeronautics Limited (HAL)** is a premier Aeronautical organization in India designing, developing, manufacturing and servicing military and civil aero planes and helicopters besides other allied areas,  HAL’s activities have been extended to cover India’s space programs as well. Currently HAL is engaged in the manufacture of its indigenously developed Advanced Light Helicopter (ALH), Light Combat Helicopter (LCH), Light Utlity Helicopter (LUH), Light Combat Aircraft (LCA) and Intermediate Jet Trainer (IJT). More than 300 Dhruvs have benn produced as of FY ending 2022.', 20),
 ('CAE Inc', NULL,
  '**CAE Inc** is the world leader in design and manufacture of civil and military flight simulators and visual systems used to train airline, business jet and military pilots. CAE is the independent civil aviation-training provider in the world, with a global network of more than 20 training centers equipped with more than 100 simulators. CAE has designed widest range of military helicopter simulators for world-wide usage. CAE will also be focusing on high growth markets such as Asia and the Middle East for the civil and military markets and is bolstering its presence on the US Military market. In India, CAE has sold simulators to Air India, Indian Airlines, Jet Airways and Air Deccan and has set up a large training facility in Bangalore to train commercial fixed-wing pilots for Airbus and Boeing 737.', 30)
) AS v(heading, subheading, body, ord)
WHERE p.slug = 'promoters';

-- Board of directors ----------------------------------------------------
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, column_headers, sort_order)
  SELECT id, 'table', 'BOARD OF DIRECTORS', ARRAY['NAME','POSITION','REPRESENTING'], 10
  FROM pages WHERE slug = 'board-of-directors' RETURNING id)
INSERT INTO section_items (section_id, text, col2, col3, sort_order, is_active)
SELECT s.id, v.name, v.pos, v.rep, v.ord, v.active FROM s, (VALUES
 ('Mr. Vikas Khurma',  'Director',         'CAE Nominee', 5,  false),
 ('Mr. James Boyle',   'Nominee Director', 'CAE',         10, true),
 ('Mr. David Nemes',   'Nominee Director', 'CAE',         20, true),
 ('Mr. Ravi Malhotra', 'Nominee Director', 'HAL',         30, true),
 ('Mrs. JayalaxmiT A', 'Nominee Director', 'HAL',         40, true)
) AS v(name, pos, rep, ord, active);

-- Facilities ------------------------------------------------------------
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, subheading, sort_order)
  SELECT id, 'list', 'TRAINING FACILITIES & INFRASTRUCTURE',
         'The HATSOFF simulator complex consist of a “Mothership” with a roll-on/roll-off (RO/RO) platform and four cockpit modules:', 10
  FROM pages WHERE slug = 'facilities' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('HAL Dhruv (Conventional variant) cockpit module', 10),
 ('Bell 412 cockpit module', 20),
 ('Eurocopter Dauphin cockpit module', 30),
 ('HAL Dhruv(Army/Air Force variant) cockpit module (yet to be received)', 40)
) AS v(t, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, subheading, sort_order)
  SELECT id, 'list', 'The “Mothership” encompasses a common platform comprising :', 20
  FROM pages WHERE slug = 'facilities' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Motion system, six degrees-of-freedom', 10),
 ('Vibration platform three degrees-of-freedom', 20),
 ('Visual display system, five-channel, 220-degree horizontal by 60-degree vertical field of view, Liquid Cystal on Silicon (LCoS) projectors', 30),
 ('CAE MedallionTM-6200 image generator', 40)
) AS v(t, o);

INSERT INTO page_sections (page_id, section_type, body, sort_order)
SELECT id, 'text', 'The flight training device (FTD) will be a “docking station’ to which any of the RORO cockpit modules can be attached, effectively converting the module into a Level 6-equivalent FTD. The docking station has its own three-channel 150 x 40 degree visual system. This will enable training on a second helicopter type while the FMS/FFS is in use.', 30
FROM pages WHERE slug = 'facilities';

INSERT INTO page_sections (page_id, section_type, column_position, image_url, image_alt, sort_order)
SELECT p.id, 'image', 'aside', v.url, v.alt, v.ord FROM pages p, (VALUES
 ('/media/images/33.jpg',   'HATSOFF simulator complex', 10),
 ('/media/images/333.jpg',  'Simulator cockpit module', 20),
 ('/media/images/3333.jpg', 'HATSOFF training infrastructure', 30)
) AS v(url, alt, ord) WHERE p.slug = 'facilities';

-- Training courses ------------------------------------------------------
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, sort_order)
  SELECT id, 'list', 'GROUND TRAINING', 10 FROM pages WHERE slug = 'ground-training' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Theoretical Knowledge for type conversion , including theoretical knowledge examination', 10),
 ('CRM courses', 20),
 ('Special VFR training', 30)
) AS v(t, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, sort_order)
  SELECT id, 'list', 'FLYING TRAINING (ON FMS/FFS)', 10 FROM pages WHERE slug = 'flying-training' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Basic conversion  on type including  critical Emergencies training on FMS/FFS ( Entry level : Fully Ops and categorized  on single/multi engine helicopter)', 10),
 ('Categorization and Instrument Rating Check', 20),
 ('Advanced Training  (Entry level – Basic conversion completed)', 30),
 ('External load operations( including winching)', 40),
 ('IF Training', 50),
 ('Training for   Hill Operations', 60),
 ('Training for offshore', 70),
 ('Training for HEMS', 80),
 ('Training for Roof Top operations', 90),
 ('Training for Desert Operations', 100)
) AS v(t, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, subheading, sort_order)
  SELECT id, 'list', 'OPERATIONAL TRAINING FOR UTILITY VERSION:', '(Entry Level – Basic and Advanced training completed)', 10
  FROM pages WHERE slug = 'operational-training' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('HPS', 10), ('EW', 20), ('NOE flying training', 30), ('NVG basic and advanced training', 40)
) AS v(t, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, subheading, sort_order)
  SELECT id, 'list', 'Weapon and tactical Training on WSI version (Will commence with Military Dhruv Cockipt)',
         '(Entry Level – Basic and Advanced training completed)', 10
  FROM pages WHERE slug = 'weapon-tactical-training' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('EO pod training', 10),
 ('Simulated weapon firing ( Turret Gun, Rockets, Air to Air Missiles, ATGM )', 20),
 ('Tactical training using Computer Generated Forces (CGF)', 30)
) AS v(t, o);

-- Certification (device certificate) -----------------------------------
-- The original page showed this table as a picture (images/certi.png);
-- it is stored here as real rows so it can be edited.
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, column_headers, sort_order)
  SELECT id, 'table', 'CERTIFICATES', ARRAY['COCKPIT','FFS','FTD'], 10
  FROM pages WHERE slug = 'certification' RETURNING id)
INSERT INTO section_items (section_id, text, col2, col3, sort_order)
SELECT s.id, v.a, v.b, v.c, v.o FROM s, (VALUES
 ('DHRUV / CIVIL', 'DGCA – LEVEL ''D''', 'LEVEL - 3', 10),
 ('BELL-412',      'DGCA – LEVEL ''D''', 'LEVEL - 3', 20),
 ('DAUPHIN',       'DGCA – LEVEL ''D''', 'LEVEL - 3', 30)
) AS v(a, b, c, o);

INSERT INTO page_sections (page_id, section_type, image_url, image_alt, sort_order, is_active)
SELECT id, 'image', '/media/images/certi.png',
       'Certificates: Dhruv/Civil, Bell-412 and Dauphin cockpits – FFS DGCA Level D, FTD Level 3', 20, false
FROM pages WHERE slug = 'certification';

-- DGCA ------------------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, link_label, link_url, sort_order)
SELECT id, 'link', 'ATO ( Approved Training Organization )', '/media/pdf/DGCA.pdf', 10
FROM pages WHERE slug = 'dgca';

-- EASA (both links were commented out on the original page) -------------
INSERT INTO page_sections (page_id, section_type, link_label, link_url, sort_order, is_active)
SELECT p.id, 'link', v.label, v.url, v.ord, false FROM pages p, (VALUES
 ('BELL FFS',    '/media/pdf/Bell FFS RE - 5 Certificate (Rev. 3).pdf', 10),
 ('DAUPHIN FFS', '/media/pdf/Dauphin FFS RE - 4 Certificate (Rev. 6).pdf', 20)
) AS v(label, url, ord) WHERE p.slug = 'easa';

-- Training technologies -------------------------------------------------
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, body, sort_order)
  SELECT id, 'list', 'TRAINING TECHNOLOGIES',
  'The HATSOFF Helicopter Training Centre has the most advanced technologies available for rotary wing aircraft training. The primary components include a full-mission simulator, flight training devices, multimedia classrooms, computer-based training, brief/debrief rooms, courseware, curricula, and training management information system. Our expert instructors are qualified for the aircraft types and missions they teach, and undergo regular training to keep their knowledge current.', 10
  FROM pages WHERE slug = 'training-technologies' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Comprehensive curricula and courseware for each aircraft type and mission', 10),
 ('Instructor-led simulation-based classroom (SBC)', 20),
 ('Training management information system', 30),
 ('Multimedia classrooms', 40),
 ('Computer-based training (CBT)', 50),
 ('Level 6-equivalent flight training device (FTD)', 60),
 ('Full-mission simulator (FMS), Level D qualified', 70),
 ('On-board instructor operator station (IOS)', 80),
 ('Off-board tactical operation station (TOS)', 90),
 ('Briefing rooms', 100),
 ('Debriefing rooms', 110)
) AS v(t, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, sort_order)
  SELECT id, 'list', 'BASIC TRAINING', 20 FROM pages WHERE slug = 'training-technologies' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Special VFR', 10),
 ('Instrument Flying', 20),
 ('Crew Resource Management (CRM)', 30),
 ('Basic tactics', 40),
 ('Formation Flying', 50),
 ('Low-level flying', 60),
 ('Desert operation', 70),
 ('Night vision goggles (NVG) introduction', 80)
) AS v(t, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, sort_order)
  SELECT id, 'list', 'ADVANCED TRAINING', 30 FROM pages WHERE slug = 'training-technologies' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Advance CRM', 10),
 ('Advanced emergency procedures', 20),
 ('Formation lead', 30),
 ('Advanced tactics', 40),
 ('Advanced NVG', 50),
 ('Nap-of-earth (NOE) flying', 60),
 ('Weapons training (Will commence with Military Dhruv Cockipt)', 70),
 ('Electronic warfare (EW) (Will commence with Military Dhruv Cockipt)', 80)
) AS v(t, o);

-- Our customers ---------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, heading, image_url, image_alt, sort_order)
SELECT id, 'image', 'OUR CUSTOMERS', '/media/images/Our Customers.jpg', 'Logos of HATSOFF customers', 10
FROM pages WHERE slug = 'our-customers';

-- Accommodation ---------------------------------------------------------
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, heading, body, sort_order)
  SELECT id, 'list', 'ACCOMMODATION',
  'In order to make it easy for trainee pilots and to cut down travel within the city, HATSOFF provides facility for stay of the visiting pilots within the campus.  The HATSOFF Air Crew Residency is equipped to equal the standards of a 4 star rated hotel and has the following facilities:', 10
  FROM pages WHERE slug = 'accommodation' RETURNING id)
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, v.t, v.o FROM s, (VALUES
 ('Fully air-conditioned suites Queen Bed, LCD TV with Satellite TV, reading table, safety locker, Fridge, Coffee/Tea Maker etc.,', 10),
 ('Vegetarian and Non Vegetarian Indian and Continental Food.', 20),
 ('Fully Equipped Gymnasium.', 30),
 ('Entertainment Centre / Music Room', 40)
) AS v(t, o);

INSERT INTO page_sections (page_id, section_type, column_position, image_url, image_alt, sort_order)
SELECT id, 'image', 'aside', '/media/images/44.jpg', 'HATSOFF Air Crew Residency', 10
FROM pages WHERE slug = 'accommodation';

-- Route map -------------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, heading, link_url, link_label, sort_order)
SELECT id, 'map', 'ROUTE MAP',
 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3888.1638944440674!2d77.68204641382884!3d12.961362290862604!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae13db3cf0c2b9%3A0xb48d91c137157f09!2sHatsoff%20Helicopter%20Training%20Private%20Limited!5e0!3m2!1sen!2sin!4v1674533090829!5m2!1sen!2sin',
 'Map to Hatsoff Helicopter Training Private Limited', 10
FROM pages WHERE slug = 'route-map';

-- Contact us ------------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, heading, sort_order)
SELECT id, 'contact', 'Please reach us', 10 FROM pages WHERE slug = 'contact-us';

-- The original page showed contact details as a picture; kept (hidden) for reference.
INSERT INTO page_sections (page_id, section_type, image_url, image_alt, sort_order, is_active)
SELECT id, 'image', '/media/images/contact.jpeg', 'Contact Us', 20, false FROM pages WHERE slug = 'contact-us';

-- Video gallery ---------------------------------------------------------
-- The original page played video/tv-documentary.gif (71 MB). It has been converted to
-- an MP4 (8 MB) with a cover picture; the GIF row is kept, switched off.
INSERT INTO page_sections (page_id, section_type, heading, link_url, link_label, image_url, sort_order)
SELECT id, 'video', 'VIDEO GALLERY', '/media/video/tv-documentary.mp4', 'HATSOFF TV documentary',
       '/media/video/tv-documentary-poster.jpg', 10
FROM pages WHERE slug = 'video-gallery';

INSERT INTO page_sections (page_id, section_type, heading, image_url, image_alt, sort_order, is_active)
SELECT id, 'image', 'VIDEO GALLERY', '/media/video/tv-documentary.gif', 'HATSOFF TV documentary', 20, false
FROM pages WHERE slug = 'video-gallery';

-- Sitemap ---------------------------------------------------------------
INSERT INTO page_sections (page_id, section_type, heading, sort_order)
SELECT id, 'sitemap', 'SITEMAP', 10 FROM pages WHERE slug = 'sitemap';

-- Photo gallery: section here, photos appended at the end of this file --
INSERT INTO page_sections (page_id, section_type, heading, sort_order)
SELECT id, 'gallery', 'PHOTO GALLERY', 10 FROM pages WHERE slug = 'photo-gallery';

-- ---------------------------------------------------------------------
-- Home page building blocks (rendered top to bottom by sort_order).
-- Wording is taken from the original site's own copy.
-- ---------------------------------------------------------------------
WITH s AS (
  INSERT INTO page_sections (page_id, section_type, subheading, heading, body, image_url, image_alt, link_label, link_url, sort_order)
  SELECT id, 'hero', 'A HAL-CAE Joint Venture',
         'Helicopter Academy to Train by Simulation of Flying',
         'The HATSOFF Helicopter Training Centre offers a comprehensive turnkey facility for Helicopter flight training on level D Simulator.',
         '/media/images/HATSOFF_STILL_10.jpg', 'HATSOFF full-mission helicopter simulator in the training hall',
         'Book Your Training', '/contact-us', 10
  FROM pages WHERE slug = 'home' RETURNING id)
INSERT INTO section_items (section_id, text, url, sort_order)
SELECT s.id, v.t, v.u, v.o FROM s, (VALUES
 ('Download Brochure', '/media/pdf/brochure_hatsoff.pdf', 10)
) AS v(t, u, o);

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, sort_order)
  SELECT id, 'stats', 20 FROM pages WHERE slug = 'home' RETURNING id)
INSERT INTO section_items (section_id, text, col2, sort_order)
SELECT s.id, v.a, v.b, v.o FROM s, (VALUES
 ('Level D', 'Full-mission simulator certified by DGCA', 10),
 ('4',       'Cockpit modules: Dhruv, Bell 412 and Dauphin', 20),
 ('220°',    'Five-channel visual display, horizontal field of view', 30),
 ('6-DOF',   'Motion system with three-degree vibration platform', 40)
) AS v(a, b, o);

INSERT INTO page_sections (page_id, section_type, subheading, heading, sort_order)
SELECT id, 'highlights', 'Training Courses', 'Ground to tactical, on one simulator platform', 30
FROM pages WHERE slug = 'home';

INSERT INTO page_sections (page_id, section_type, subheading, heading, body, image_url, image_alt, link_label, link_url, sort_order)
SELECT id, 'split', 'About Us', 'A joint venture of HAL and CAE',
'The Helicopter Academy to Train by Simulation of Flying (HATSOFF) is a joint venture of Hindustan Aeronautics Limited (HAL) of India and CAE of Canada. The HATSOFF Helicopter Training Centre offers a comprehensive turnkey facility for Helicopter flight training on level D Simulator.

Beginning in 2010, HATSOFF has started offering complete training solutions for the Bell 412, the Eurocopter Dauphin AS365N3 and Civil/Conventional variants of the HAL built Dhruv Advanced Light Helicopter.',
'/media/images/gallery/HATSOFF_STILL_05.jpg', 'The HATSOFF training centre building in Bangalore',
'Our Promoters', '/promoters', 40
FROM pages WHERE slug = 'home';

WITH s AS (
  INSERT INTO page_sections (page_id, section_type, subheading, heading, sort_order)
  SELECT id, 'cards', 'Facilities', 'Training facilities & infrastructure', 50
  FROM pages WHERE slug = 'home' RETURNING id)
INSERT INTO section_items (section_id, text, col2, url, image_url, image_alt, sort_order)
SELECT s.id, v.t, v.d, v.u, v.i, v.a, v.o FROM s, (VALUES
 ('Simulator Complex',
  'A “Mothership” with a roll-on/roll-off (RO/RO) platform and four cockpit modules, plus a docking-station FTD for a second helicopter type.',
  '/facilities', '/media/images/gallery/HATSOFF_STILL_16.jpg', 'Pilots in a HATSOFF simulator cockpit', 10),
 ('Training Technologies',
  'Full-mission simulator, flight training devices, multimedia classrooms, computer-based training and brief/debrief rooms.',
  '/training-technologies', '/media/images/gallery/4.jpg', 'Simulation-based classroom at HATSOFF', 20),
 ('Accommodation',
  'The HATSOFF Air Crew Residency within the campus is equipped to equal the standards of a 4 star rated hotel.',
  '/accommodation', '/media/images/gallery/8.jpg', 'A suite at the HATSOFF Air Crew Residency', 30)
) AS v(t, d, u, i, a, o);

INSERT INTO page_sections (page_id, section_type, heading, body, image_url, image_alt, link_label, link_url, sort_order)
SELECT id, 'cta', 'Book Your Training',
       'Speak to our training administrator and scheduler to plan type conversion, recurrent or advanced training on our Level D simulator.',
       '/media/images/gallery/HATSOFF_STILL_07.jpg', '', 'Contact Us', '/contact-us', 60
FROM pages WHERE slug = 'home';

-- Short lines shown under page titles
UPDATE pages p SET subtitle = v.sub FROM (VALUES
 ('promoters',             'A joint venture of Hindustan Aeronautics Limited (HAL) of India and CAE of Canada'),
 ('facilities',            'A Level D full-mission simulator complex with four cockpit modules'),
 ('training-technologies', 'The most advanced technologies available for rotary wing aircraft training'),
 ('accommodation',         'The HATSOFF Air Crew Residency, within the campus'),
 ('contact-us',            'Sys No 3 & 4, Vibuthipura, Opp. ARDC, HAL, Bangalore'),
 ('privacy-policy',        'How we handle your personal data')
) AS v(slug, sub) WHERE p.slug = v.slug;

-- Search-engine description (other pages use the default_meta_description setting)
UPDATE pages SET meta_description = 'How HATSOFF Helicopter Training Pvt. Ltd. collects, uses and protects personal data on this website, including the chat assistant.'
 WHERE slug = 'privacy-policy';

-- ---------------------------------------------------------------------
-- Home page training boxes
-- ---------------------------------------------------------------------
INSERT INTO home_highlights (title, summary, accent_color, link_url, image_url, image_alt, sort_order) VALUES
 ('Ground Training',
  'Theoretical Knowledge for type conversion, including theoretical knowledge examination',
  '#fdc131', '/ground-training', '/media/images/img1.jpg', 'Helicopters lined up on a runway', 10),
 ('Flying Training',
  'Basic conversion  on type including  critical Emergencies training on FMS/FFS ( Entry level : Fully Ops and categorized  on single/multi engine helicopter)',
  '#b3cb15', '/flying-training', '/media/images/img2.jpg', 'Helicopter landing on a ship deck', 20),
 ('Operational Training',
  E'HPS\nEW\nNOE flying training\nNVG basic and advanced training',
  '#59b591', '/operational-training', '/media/images/img3.jpg', 'Troops rappelling from a hovering helicopter', 30),
 ('Weapon and Tactical Training',
  E'EO pod training\nSimulated weapon firing ( Turret Gun, Rockets, Air to Air Missiles, ATGM\n(when available)',
  '#b675a7', '/weapon-tactical-training', '/media/images/img4.jpg', 'Helicopter releasing flares', 40);

-- ---------------------------------------------------------------------
-- News ticker (hidden on the original site; enable via site_settings)
-- ---------------------------------------------------------------------
INSERT INTO news_items (source, title, url, sort_order) VALUES
 ('''DHRUV SIMULATOR CERTIFIED BY DGCA'', IAF PILOTS TRAINING COMMENCED.', 'India certifies first Dhruv simulator', 'http://www.flightglobal.com/articles/2011/05/27/357273/india-certifies-first-dhruv-simulator.html', 10),
 (NULL, 'HAL''s Dhruv simulator receives highest level certification from DGCA', 'http://oneclick.indiatimes.com/article/08Y0dSx7dU8LC?q=Bangalore', 20),
 (NULL, 'Dhruv helicopter simulator certified to Level D', 'http://www.helicoptersmagazine.com/content/view/2787/38/', 30),
 ('Bangalore Mirror', 'Arachnid in stealth mode', 'http://www.bangaloremirror.com/columns/work/Arachnid-in-stealth-mode/articleshow/22372973.cms', 40),
 ('ROTORANDWING MAGAZINE', 'ROTORANDWING MAGAZINE Rev 2.0 2013-14', '/media/pdf/ROTORANDWING Magazine Rev 2.0 2013-14.pdf', 50),
 ('Aviation Week', 'SHOWNEWS', 'http://in.zinio.com/reader.jsp?issue=416155903&o=ext', 60),
 ('Flight Global', 'AERO INDIA:HAL, CAE open helicopter simulator centre', 'http://www.flightglobal.com/articles/2011/02/09/352936/aero-india-hal-cae-open-helicopter-simulator-centre.html', 70),
 ('Times of India', 'India''s first full-fidelity copter simulator certified', 'http://economictimes.indiatimes.com/news/news-by-industry/transportation/airlines-/-aviation/Indias-first-full-fidelity-copter-simulator-certified/articleshow/6119035.cms', 80),
 (NULL, 'HAL Dhruv Simulator Cockpit at HATSOFF', 'http://1click.indiatimes.com/article/07XCh1u43xczA?q=Canada', 90),
 ('Deccan Herald', 'Dhruv simulator cockpit arrives', 'http://www.deccanherald.com/content/134627/dhruv-simulator-cockpit-arrives.html', 100),
 ('Aviationtoday', 'Dhruv Sim Arrives at HATSOFF', 'http://www.aviationtoday.com/rw/training:regions/indiapak/', 110),
 ('DNA', 'New helicopter simulation facility set to go live in Bangalore', 'http://www.dnaindia.com/bangalore/report_new-helicopter-simulation-facility-set-to-go-live-in-bangalore_1403174', 120),
 ('The HINDU', 'Helicopter simulator academy to come up in Bangalore', 'http://www.thehindu.com/incoming/article108170.ece?textsize=small&test=2', 130),
 ('Deccan Chronicle', 'India''s first full-fidelity copter simulator certified', 'http://www.deccanchronicle.com/national/indias-first-full-fidelity-copter-simulator-certified-851', 140),
 ('NEW CERTIFICATIONS', 'BELL 412 COCKPIT FLIGHT TRAINING DEVICE (FTD) CERTIFIED BY DGCA and CAA of UK on behalf of EASA.', NULL, 150),
 (NULL, 'DHRUV CIVIL & CONVENTIONAL COCKPIT FLIGHT TRAINING DEVICE (FTD) CERTIFIED BY DGCA', NULL, 160),
 (NULL, 'QUALITY AUDIT OF HATSOFF TRAINING FACILITIES SUCCESSFULLY CONDUCTED BY CAA, UNITED KINGDOM', NULL, 170);

-- ---------------------------------------------------------------------
-- Contact details (transcribed from the original contact image)
-- ---------------------------------------------------------------------
INSERT INTO contact_details (kind, label, value, sort_order) VALUES
 ('address', 'Address', E'HATSOFF Helicopter Training Pvt Ltd.,\nSys No 3 & 4, Vibuthipura,\nOpp. ARDC, HAL,\nMarathahalli Post, Karnataka,\nBangalore – 560037, India', 10),
 ('phone',   'Board No',                                 '080-25120100',     20),
 ('phone',   'Chief of Training',                        '080-25120104',     30),
 ('phone',   'Training Administrator & Scheduler',       '080-25120115/ 03', 40),
 ('phone',   'Admin & Finance',                          '080-25120106/ 117',50),
 ('phone',   'Engineering',                              '080-25120105/ 23', 60),
 ('phone',   'Air Crew Residence',                       '080-25120150',     70),
 ('fax',     'Fax',                                      '080-25226481',     80),
 ('email',   'Email',                                    'contactus@hatsoff-training.com', 90),
 ('website', 'Website',                                  'www.hatsoff-training.com', 100);

-- ---------------------------------------------------------------------
-- Photo gallery images (order matches the original slideshow)
-- ---------------------------------------------------------------------
INSERT INTO section_items (section_id, image_url, image_alt, text, sort_order)
SELECT s.id, '/media/images/gallery/' || v.file, 'HATSOFF photo ' || v.ord, NULL, v.ord * 10
FROM page_sections s
JOIN pages p ON p.id = s.page_id AND p.slug = 'photo-gallery' AND s.section_type = 'gallery'
CROSS JOIN (VALUES
 ('1.jpg', 1),
 ('2.jpg', 2),
 ('3.jpg', 3),
 ('4.jpg', 4),
 ('5.jpg', 5),
 ('6.jpg', 6),
 ('7.jpg', 7),
 ('8.jpg', 8),
 ('9.jpg', 9),
 ('10.jpg', 10),
 ('20.jpg', 11),
 ('21.jpg', 12),
 ('22.jpg', 13),
 ('23.jpg', 14),
 ('24.jpg', 15),
 ('25.jpg', 16),
 ('26.jpg', 17),
 ('27.jpg', 18),
 ('28.jpg', 19),
 ('29.jpg', 20),
 ('30.jpg', 21),
 ('31.jpg', 22),
 ('DSC_0157.JPG', 23),
 ('DSC_0158.JPG', 24),
 ('DSC_0169.JPG', 25),
 ('DSC_0268.JPG', 26),
 ('DSC_0790.JPG', 27),
 ('DSC_0791.JPG', 28),
 ('DSC_0791A.JPG', 29),
 ('DSC_0792.JPG', 30),
 ('DSC_0794.JPG', 31),
 ('DSC_0795.JPG', 32),
 ('DSC_0800.JPG', 33),
 ('DSC_0827.JPG', 34),
 ('DSC_0834.JPG', 35),
 ('DSC_0919.JPG', 36),
 ('DSC_0939.JPG', 37),
 ('DSC_0969.JPG', 38),
 ('DSC_2746.JPG', 39),
 ('DSC_3424.JPG', 40),
 ('DSC_4889.JPG', 41),
 ('DSC_4890.JPG', 42),
 ('DSC_4905.JPG', 43),
 ('DSC_6030.JPG', 44),
 ('DSC_6049.JPG', 45),
 ('DSC_6050.JPG', 46),
 ('DSC_6232.JPG', 47),
 ('DSC00091.JPG', 48),
 ('DSC00092.JPG', 49),
 ('DSC00110.JPG', 50),
 ('DSC00110A.JPG', 51),
 ('DSC00126.JPG', 52),
 ('DSC00150.JPG', 53),
 ('DSC00154.JPG', 54),
 ('DSC00166.JPG', 55),
 ('DSC00168.JPG', 56),
 ('DSC00174.JPG', 57),
 ('DSC00174A.JPG', 58),
 ('DSC00205.JPG', 59),
 ('DSC00206.JPG', 60),
 ('DSC00212.JPG', 61),
 ('DSC00216.JPG', 62),
 ('DSC00217.JPG', 63),
 ('DSC00218.JPG', 64),
 ('DSC00229.JPG', 65),
 ('DSC00233.JPG', 66),
 ('DSC00238.JPG', 67),
 ('DSC00245.JPG', 68),
 ('DSC00250.JPG', 69),
 ('DSC00253.JPG', 70),
 ('DSC00265.JPG', 71),
 ('DSC00272.JPG', 72),
 ('DSC00273.JPG', 73),
 ('DSC00319.JPG', 74),
 ('DSC00334.JPG', 75),
 ('DSC00339.JPG', 76),
 ('DSC00382.JPG', 77),
 ('DSC00382A.JPG', 78),
 ('DSC00383.JPG', 79),
 ('DSC00387.JPG', 80),
 ('DSC00406.JPG', 81),
 ('DSC00407.JPG', 82),
 ('DSC00411.JPG', 83),
 ('DSC00430.JPG', 84),
 ('DSC00471.JPG', 85),
 ('DSC00709.JPG', 86),
 ('DSC00720.JPG', 87),
 ('DSC00750.JPG', 88),
 ('DSC00765.JPG', 89),
 ('DSC00807.JPG', 90),
 ('DSC00817.JPG', 91),
 ('DSC00819.JPG', 92),
 ('DSC00837.JPG', 93),
 ('DSC00838.JPG', 94),
 ('DSC01009.JPG', 95),
 ('DSC01010.JPG', 96),
 ('DSC01012.JPG', 97),
 ('DSC01019.JPG', 98),
 ('DSC01287.JPG', 99),
 ('DSC01309.JPG', 100),
 ('DSC01309A.JPG', 101),
 ('DSC01364.JPG', 102),
 ('DSC01366.JPG', 103),
 ('DSC01390.JPG', 104),
 ('DSC01546.JPG', 105),
 ('DSC01555.JPG', 106),
 ('DSC01556.JPG', 107),
 ('DSC01748.JPG', 108),
 ('DSC02023.JPG', 109),
 ('DSC02163.JPG', 110),
 ('DSC02396.JPG', 111),
 ('DSC02459.JPG', 112),
 ('DSC02493.JPG', 113),
 ('DSC02531.JPG', 114),
 ('DSC02544.JPG', 115),
 ('DSC02630.JPG', 116),
 ('DSC02921.JPG', 117),
 ('DSC03170.JPG', 118),
 ('DSC03185.JPG', 119),
 ('DSC03329.JPG', 120),
 ('DSC03490.JPG', 121),
 ('DSC03709.JPG', 122),
 ('DSC04143.JPG', 123),
 ('DSC04221.JPG', 124),
 ('DSC04427.JPG', 125),
 ('DSC05170.JPG', 126),
 ('DSC05332.JPG', 127),
 ('DSC05334.JPG', 128),
 ('DSC05678.JPG', 129),
 ('DSC6275.jpg', 130),
 ('DSC6299.jpg', 131),
 ('DSC6347.jpg', 132),
 ('DSC06637.JPG', 133),
 ('DSC06641.JPG', 134),
 ('DSC07338.JPG', 135),
 ('DSC07693.JPG', 136),
 ('DSC07884.JPG', 137),
 ('DSC08332.JPG', 138),
 ('DSC08335.JPG', 139),
 ('DSC08799.JPG', 140),
 ('DSC09034.JPG', 141),
 ('HATSOFF_STILL_05.jpg', 142),
 ('HATSOFF_STILL_06.jpg', 143),
 ('HATSOFF_STILL_07.jpg', 144),
 ('HATSOFF_STILL_16.jpg', 145),
 ('IMG_1946.JPG', 146),
 ('IMG_2184.JPG', 147),
 ('IMG_2317.JPG', 148),
 ('IMG_2321.JPG', 149),
 ('IMG_2326.JPG', 150),
 ('IMG_2380.JPG', 151),
 ('IMG_2386.JPG', 152),
 ('IMG_2391.JPG', 153),
 ('IMG_2401.JPG', 154),
 ('IMG_2403.JPG', 155),
 ('kjhjsh.jpeg', 156),
 ('Photo 4.jpg', 157)
) AS v(file, ord);

-- ---------------------------------------------------------------------
-- Privacy Policy (the chat assistant collects email addresses and phone numbers)
-- ---------------------------------------------------------------------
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
 WHERE p.slug = 'privacy-policy';

-- ---------------------------------------------------------------------
-- Chat assistant: the buttons offered after "How can I help you?"
-- ---------------------------------------------------------------------
INSERT INTO chat_suggestions (label, question, page_id, sort_order)
SELECT v.label, v.question, p.id, v.sort_order
  FROM (VALUES
    ('Training courses', 'Which training courses do you offer?', NULL,                    10),
    ('Simulators',       'Tell me about your simulators',        'training-technologies', 20),
    ('Facilities',       'What facilities do you have?',         'facilities',            30),
    ('Accommodation',    'I want to know about the accommodation', 'accommodation',       40),
    ('Certificates',     'Which certificates do you have?',      NULL,                    50),
    ('How to reach us',  'Where are you located?',               NULL,                    60),
    ('Contact us',       'How can I contact you?',               NULL,                    70)
  ) AS v(label, question, slug, sort_order)
  LEFT JOIN pages p ON p.slug = v.slug
 ORDER BY v.sort_order;

COMMIT;
