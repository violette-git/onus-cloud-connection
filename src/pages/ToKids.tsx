/** /kids is a page of its own (public/kids/), outside this app. Someone who gets here from inside the app is sent on to it. */
import { useEffect } from "react";
import { PageLoading } from "../components/States";

export default function ToKids() {
  useEffect(() => window.location.replace("/kids/index.html"), []);
  return <PageLoading />;
}
