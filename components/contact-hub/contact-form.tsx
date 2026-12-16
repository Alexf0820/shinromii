"use client";

import Link from "next/link";
import { type FormEvent, useRef, useState } from "react";
import styles from "./contact.module.css";

const maxBytes = 16_384;
function serializeForm(form?: HTMLFormElement) {
  const data = form ? new FormData(form) : null;
  const read = (key: string) => data?.get(key) ?? "";
  return JSON.stringify({ name: read("name"), email: read("email"), subject: read("subject"),
    message: read("message"), honeypot: read("website") });
}
const remainingBytes = (body: string) => maxBytes - new TextEncoder().encode(body).byteLength;

export function ContactForm({ english = false }: { english?: boolean }) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error" | "invalid" | "limited">("idle");

  const [remaining, setRemaining] = useState(() => remainingBytes(serializeForm()));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (submitting.current || !form.reportValidity()) return;
    const body = serializeForm(form);
    const left = remainingBytes(body);
    setRemaining(left);
    if (left < 0) return;
    submitting.current = true;
    setPending(true);
    setStatus("idle");
    try {
      const response = await fetch("/api/contact", {
        method: "POST", headers: { "Content-Type": "application/json" }, body,
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 429) { setStatus("limited"); return; }
      if (response.status === 422) { setStatus("invalid"); return; }
      if (response.status !== 201 || !(await response.json())?.ok) throw new Error("Unable to send");
      form.reset();
      setRemaining(remainingBytes(serializeForm()));
      setStatus("success");
    } catch { setStatus("error"); }
    finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return <>
    <form className={styles.form} onSubmit={handleSubmit} onInput={event => {
      setRemaining(remainingBytes(serializeForm(event.currentTarget)));
      setStatus("idle");
    }} noValidate aria-busy={pending}>
      <div className={styles.field}><label htmlFor="contact-name">{english ? "Name" : "お名前"} <span>{english ? "Required" : "必須"}</span></label><input id="contact-name" readOnly={pending} name="name" autoComplete="name" required maxLength={120} /></div>
      <div className={styles.field}><label htmlFor="contact-email">{english ? "Email" : "メールアドレス"} <span>{english ? "Required" : "必須"}</span></label><input id="contact-email" readOnly={pending} name="email" type="email" autoComplete="email" required maxLength={254} /></div>
      <div className={styles.field}><label htmlFor="contact-subject">{english ? "Subject" : "件名"} <span>{english ? "Required" : "必須"}</span></label><input id="contact-subject" readOnly={pending} name="subject" required maxLength={200} /></div>
      <div className={styles.field}><label htmlFor="contact-message">{english ? "Message" : "お問い合わせ内容"} <span>{english ? "Required" : "必須"}</span></label><textarea id="contact-message" readOnly={pending} name="message" aria-describedby="contact-budget" aria-invalid={remaining < 0} required maxLength={10_000} rows={8} /></div>
      <p id="contact-budget" className={styles.budget} data-over={remaining < 0} role={remaining < 0 ? "alert" : undefined}>
        {remaining < 0 ? (english ? "Over by " + (-remaining) + " bytes. Shorten the message." :
          "送信容量を" + (-remaining) + "バイト超えています。本文などを短くしてください。") :
          (english ? remaining + " bytes remaining for all fields." : "送信容量の残り " + remaining.toLocaleString("ja-JP") + " バイト（全項目の合計・日本語は1文字約3バイト）")}
      </p>
      <aside className={styles.note} aria-labelledby="reply-note-title">
        <strong id="reply-note-title">{english ? "About inquiries" : "お問い合わせについて"}</strong>
        <p>{english ? "We cannot promise an individual reply. Depending on the content, we may be unable to respond." : "いただいた内容への個別のご返信はお約束しておりません。内容によっては返信できない場合がありますので、あらかじめご了承ください。"}</p>
      </aside>
      <div className={styles.honeypot} aria-hidden="true"><label htmlFor="contact-website">Website</label><input id="contact-website" name="website" tabIndex={-1} autoComplete="off" maxLength={200} /></div>
      <p className={styles.privacy}>{english ? "Do not include grades, school names or private notes. " : "成績・学校名・相談メモなど、対応に不要な個人情報は書かないでください。"}
        <Link href="/privacy">{english ? "Privacy" : "送信情報の取り扱い"}</Link>
      </p>
      {status === "invalid" && <p className={styles.feedback} role="alert">{english ? "Check the fields and remove any HTML." : "入力欄の空白・メールアドレス・HTMLタグの有無を確認してください。"}</p>}
      {status === "success" && <div className={styles.feedback} role="status"><p>{english ? "Your inquiry has been sent." : "お問い合わせを送信しました。"}</p><small>{english ? "An individual reply is not guaranteed." : "※個別のご返信をお約束するものではありません。"}</small></div>}
      {status === "error" && <p className={`${styles.feedback} ${styles.error}`} role="alert">{english ? "Unable to send. Please try again later." : "送信できませんでした。時間をおいてもう一度お試しください。"}</p>}
      {status === "limited" && <p className={`${styles.feedback} ${styles.error}`} role="alert">{english ? "Too many messages. Please wait before trying again." : "送信回数が多いため、しばらく時間をおいてからもう一度お試しください。"}</p>}
      <button className={styles.submit} type="submit" disabled={pending || remaining < 0}>{pending ? (english ? "Sending..." : "送信中...") : (english ? "Send inquiry" : "お問い合わせを送信する")}</button>
    </form>
  </>;
}
