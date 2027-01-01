// Where to go after login. Only paths inside this app are accepted, so a crafted
// link can never send a user to another website.
const STUDENT_PATHS = ["/apply/", "/applications", "/profile", "/campus-detail", "/search"];

export function safeReturnTo(path, role) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return "";
  if (role !== "student") return "";
  return STUDENT_PATHS.some((prefix) => path.startsWith(prefix)) ? path : "";
}
