// Written on the server, then again as the reader fills in the report.
export function claimMail(email: string, id: string, text: string) {
  return (
    "mailto:" +
    email +
    "?subject=" +
    encodeURIComponent("Problem with claim " + id) +
    "&body=" +
    encodeURIComponent(text.replaceAll(/\r?\n/g, "\r\n"))
  );
}
