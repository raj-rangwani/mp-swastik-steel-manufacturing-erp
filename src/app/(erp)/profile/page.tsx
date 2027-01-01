import type { Metadata } from "next";
import { MyProfile } from "@/components/access/my-profile";

export const metadata: Metadata = { title: "My Profile" };

export default function Page() {
  return <MyProfile />;
}
