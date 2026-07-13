export function extractCourseProperty(html: string): Record<string, string> {
  const result: Record<string, string> = {};

  const selectMatch = html.match(/<select[^>]*name="kcxz"[^>]*>([\s\S]*?)<\/select>/i);
  if (!selectMatch) return result;

  const optionRegex = /<option\s+value="([^"]*)"[^>]*>([^<]*)<\/option>/gi;
  let match;
  while ((match = optionRegex.exec(selectMatch[1])) !== null) {
    const value = match[1];
    const text = match[2].trim();
    if (value !== "" && !(text in result)) {
      result[text] = value;
    }
  }

  return result;
}