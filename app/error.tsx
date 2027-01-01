"use client";
import PantallaDeError from "./pantalla-de-error";

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <PantallaDeError {...props} />;
}
