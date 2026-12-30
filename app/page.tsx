import { redirect } from "next/navigation";

// Until there are enough designs for a gallery, open on the first one.
export default function Home() {
  redirect("/metro");
}
