// The chat assistant (the helicopter button on every page) and the chat enquiries in the
// admin portal.
import { expect, test } from '@playwright/test';
import { api, collectErrors, toast, token } from './helpers.js';

const openChat = async (page) => {
  await page.getByRole('button', { name: 'Chat with the HATSOFF Assistant' }).click();
  return page.getByRole('dialog', { name: 'HATSOFF Assistant' });
};

async function leaveDetails(chat, email, phone) {
  await chat.getByLabel('Your email address').fill(email);
  await chat.getByLabel('Your email address').press('Enter');
  await chat.getByLabel('Your phone number').fill(phone);
  await chat.getByLabel('Your phone number').press('Enter');
  await expect(chat.getByText('How can I help you today?')).toBeVisible();
}

test.describe('a visitor', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('is asked for an email address, then a phone number, and gets answers from the website with a link', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/facilities');
    const chat = await openChat(page);
    await expect(chat.getByText("To get started, what's your email address?")).toBeVisible();
    await expect(chat.getByText(/We use your email address and phone number only/)).toBeVisible();

    // Wrong details are explained, and asked for again.
    await chat.getByLabel('Your email address').fill('pilot@');
    await chat.getByLabel('Your email address').press('Enter');
    await expect(chat.getByText("That doesn't look like an email address. Could you check it?")).toBeVisible();
    await chat.getByLabel('Your email address').fill('e2e-visitor@example.com');
    await chat.getByRole('button', { name: 'Send' }).click();
    await chat.getByLabel('Your phone number').fill('12');
    await chat.getByLabel('Your phone number').press('Enter');
    await expect(chat.getByText(/Please enter a phone number with 7 to 15 digits/)).toBeVisible();
    await chat.getByLabel('Your phone number').fill('+91 98450 12345');
    await chat.getByLabel('Your phone number').press('Enter');
    await expect(chat.getByText('How can I help you today?')).toBeVisible();

    // A suggestion button: what the Accommodation page says, and a link to it.
    await chat.getByRole('button', { name: 'Accommodation', exact: true }).click();
    await expect(chat.getByText(/4 star rated hotel/)).toBeVisible();
    await expect(chat.getByText('Fully Equipped Gymnasium.')).toBeVisible();

    // A typed question with several answers: a link to each page.
    await chat.getByLabel('Your question').fill('Which training courses do you offer?');
    await chat.getByLabel('Your question').press('Enter');
    await expect(chat.getByText('These are our training courses:')).toBeVisible();
    await expect(chat.getByRole('link', { name: /^Flying Training/ })).toBeVisible();

    // The link opens the page; on a computer the chat stays open beside it.
    await chat.getByRole('link', { name: 'Open the Accommodation page' }).click();
    await expect(page).toHaveURL(/\/accommodation$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Accommodation' })).toBeVisible();
    await expect(chat).toBeVisible();

    // Escape closes it and puts the keyboard back on the helicopter button.
    await page.keyboard.press('Escape');
    await expect(chat).toBeHidden();
    await expect(page.getByRole('button', { name: 'Chat with the HATSOFF Assistant' })).toBeFocused();

    // Reloading keeps the conversation; another day (a new session) starts with "Welcome back".
    await page.reload();
    await expect((await openChat(page)).getByText('Fully Equipped Gymnasium.')).toBeVisible();
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    const again = await openChat(page);
    await expect(again.getByText('Welcome back! How can I help you today?')).toBeVisible();
    await expect(again.getByLabel('Your question')).toBeVisible();
    await again.getByRole('button', { name: 'How to reach us', exact: true }).click();
    await expect(again.getByRole('link', { name: 'See the route map' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the privacy policy is linked under the privacy note, and questions about personal data are answered from it', async ({ page }) => {
    await page.goto('/');
    const chat = await openChat(page);
    await chat.getByRole('link', { name: 'Read our privacy policy' }).click();
    await expect(page).toHaveURL(/\/privacy-policy$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
    await expect(chat).toBeVisible(); // on a computer the chat stays open beside the page

    await leaveDetails(chat, 'e2e-privacy@example.com', '9845011224');
    await chat.getByLabel('Your question').fill('What do you do with my phone number?');
    await chat.getByLabel('Your question').press('Enter');
    await expect(chat.getByText('What we collect:')).toBeVisible();
    await expect(chat.getByRole('link', { name: 'Open the Privacy Policy page' })).toBeVisible();
  });

  test("questions the website can't answer are passed to the team, with the visitor's email address", async ({ page }) => {
    await page.goto('/');
    const chat = await openChat(page);
    await leaveDetails(chat, 'e2e-team@example.com', '080 2512 0100');

    await chat.getByLabel('Your question').fill('Do you have parking for my car?');
    await chat.getByLabel('Your question').press('Enter');
    await expect(chat.getByText(/passed your question to our team\. They'll reply to e2e-team@example\.com/)).toBeVisible();
    await expect(chat.getByRole('link', { name: 'Open the Contact Us page' }).last()).toBeVisible();

    await chat.getByLabel('Your question').fill('How much does the flying training cost?');
    await chat.getByLabel('Your question').press('Enter');
    await expect(chat.getByText(/Prices depend on the course/)).toBeVisible();
    await expect(chat.getByRole('link', { name: 'Open the Flying Training page' })).toBeVisible();
  });
});

test('the team sees each enquiry and its questions in the admin portal, and marks it contacted', async ({ page }) => {
  await page.goto('/admin');
  await page.getByRole('link', { name: /new chat enquir/ }).click();
  await expect(page.getByRole('heading', { name: 'Chat enquiries' })).toBeVisible();

  const row = page.getByRole('button', { name: /e2e-team@example\.com/ });
  await expect(row).toContainText('For the team: 2');
  await expect(row).toContainText('080 2512 0100');
  await row.click();
  const panel = page.getByRole('dialog', { name: 'e2e-team@example.com' });
  await expect(panel.getByText('“Do you have parking for my car?”')).toBeVisible();
  await expect(panel.getByText('nothing on the website matched')).toBeVisible();
  await expect(panel.getByText('Asked about prices')).toBeVisible();

  await panel.getByRole('radio', { name: 'Contacted' }).click();
  await expect(toast(page, 'Marked as contacted')).toBeVisible();
  await panel.getByLabel('Notes for the team').fill('Called back, sending the price list');
  await panel.getByRole('button', { name: 'Save notes' }).click();
  await expect(toast(page, 'Notes saved')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: /^Contacted/ }).click();
  await expect(page.getByRole('button', { name: /e2e-team@example\.com/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /e2e-visitor@example\.com/ })).toHaveCount(0);
  await page.getByLabel('Search chat enquiries').fill('price list');
  await expect(page.getByRole('button', { name: /e2e-team@example\.com/ })).toBeVisible();

  // The spreadsheet download (the browser's own login is used).
  const href = await page.getByRole('link', { name: /Export/ }).getAttribute('href');
  const csv = await page.request.get(href);
  expect(csv.headers()['content-type']).toContain('text/csv');
  expect(await csv.text()).toContain('e2e-team@example.com');

  // The chat's own texts and buttons are a click away.
  await page.getByRole('link', { name: 'Chat suggestions' }).first().click();
  await expect(page.getByRole('heading', { name: 'Chat suggestions' })).toBeVisible();
  await expect(page.getByText('I want to know about the accommodation')).toBeVisible();
});

test('an admin deletes an enquiry for good; that visitor is then asked again, and Start over begins afresh', async ({ page, browser }) => {
  // A visitor (in their own browser) leaves their details and asks something.
  const visitorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const visitor = await visitorContext.newPage();
  await visitor.goto('/');
  const chat = await openChat(visitor);
  await leaveDetails(chat, 'e2e-delete@example.com', '9845011223');
  await chat.getByRole('button', { name: 'Facilities', exact: true }).click();
  await expect(chat.getByRole('link', { name: 'Open the Facilities page' })).toBeVisible();

  // The admin deletes the enquiry in the portal.
  await page.goto('/admin/chat');
  await page.getByRole('button', { name: /e2e-delete@example\.com/ }).click();
  await page.getByRole('dialog', { name: 'e2e-delete@example.com' }).getByRole('button', { name: 'Delete this enquiry' }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(toast(page, 'Deleted the enquiry from e2e-delete@example.com')).toBeVisible();
  await expect(page.getByRole('button', { name: /e2e-delete@example\.com/ })).toHaveCount(0);

  // The visitor's next question: their details are gone, so the chat asks for them again.
  await chat.getByLabel('Your question').fill('Is there a gym?');
  await chat.getByLabel('Your question').press('Enter');
  await expect(chat.getByText(/Sorry, I need your details again/)).toBeVisible();
  await expect(chat.getByLabel('Your email address')).toBeVisible();

  // Start over: a fresh conversation.
  await chat.getByRole('button', { name: 'Start over with new details' }).click();
  await expect(chat.getByText('Is there a gym?')).toHaveCount(0);
  await expect(chat.getByText("To get started, what's your email address?")).toBeVisible();
  await visitorContext.close();
});

test('switched off under Site settings, the helicopter button disappears', async ({ page, request }) => {
  const jwt = await token(request);
  const setChat = async (value) => expect((await api(request, jwt, 'PUT', '/tables/site_settings/rows/chat_enabled', { value })).status).toBe(200);
  await setChat('false');
  try {
    await page.goto('/facilities');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chat with the HATSOFF Assistant' })).toHaveCount(0);
  } finally {
    await setChat('true');
  }
  await page.goto('/facilities');
  await expect(page.getByRole('button', { name: 'Chat with the HATSOFF Assistant' })).toBeVisible();
});
