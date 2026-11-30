// Loaded before every test file (see "test" in package.json): runs the server code in test
// mode, so no email is really sent (it goes to the outbox in src/mail.js) and request
// logging stays quiet.
process.env.NODE_ENV = 'test';
