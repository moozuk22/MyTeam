import type { Metadata } from "next";
import BugReportsClient from "./page.client";

export const metadata: Metadata = {
  title: "Сигнали | Admin",
};

export default function BugReportsPage() {
  return <BugReportsClient />;
}
