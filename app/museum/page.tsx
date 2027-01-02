import { redirect } from "next/navigation";

// Preserve existing bookmarks without exposing the retired discovery feed.
export default function MuseumPage() {
  redirect("/empyrean");
}
