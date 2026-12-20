"use client";

import { useEffect } from "react";

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function checkLink(event: MouseEvent) {
      if (!(event.target instanceof Element) || event.ctrlKey || event.metaKey) return;
      if (event.target.closest('a[href]:not([target="_blank"])') && !window.confirm("保存していない変更を破棄して移動しますか？")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", checkLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", checkLink, true);
    };
  }, [dirty]);
}
