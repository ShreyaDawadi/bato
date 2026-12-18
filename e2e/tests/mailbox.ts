/** Reads the emails Bato sent during the tests, from the mailbox of the test stack. */
import { expect } from "@playwright/test";

const MAILBOX = "http://localhost:8026/api/v1";
type Found = { messages: { ID: string; Subject: string }[] };

async function search(to: string): Promise<Found["messages"]> {
  const response = await fetch(`${MAILBOX}/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await response.json()) as Found).messages;
}

export const subjectsTo = async (to: string) => (await search(to)).map(({ Subject }) => Subject);

/** Waits for an email with this subject and returns the first link in it. */
export async function linkIn(to: string, subject: RegExp): Promise<string> {
  let id: string | undefined;
  await expect
    .poll(async () => (id = (await search(to)).find(({ Subject }) => subject.test(Subject))?.ID), {
      message: `an email to ${to} about ${subject}`,
    })
    .toBeTruthy();
  const { Text, HTML } = (await (await fetch(`${MAILBOX}/message/${id}`)).json()) as { Text: string; HTML: string };
  const link = Text.match(/https?:\S+/)![0];
  expect(HTML).toContain(`href="${link}"`);
  return link;
}
