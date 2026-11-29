import { useCallback, useEffect, useState } from "react";
import { getUser } from "../auth/token";

function key(kind) {
  const date = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
  return `tabi.quota.${getUser()?.userId}.${date}.${kind}`;
}
export function usePlaceQuota(kind) {
  const read = () => sessionStorage.getItem(key(kind)) || "";
  const [message,setMessage] = useState(read);
  useEffect(() => {
    const sync = () => setMessage(sessionStorage.getItem(key(kind)) || "");
    let timer;
    function scheduleMidnight() {
      const dayMs = 86400000;
      const untilMidnight = dayMs - (Date.now() + 9 * 3600000) % dayMs;
      timer = setTimeout(() => { sync(); scheduleMidnight(); }, untilMidnight + 50);
    }
    scheduleMidnight();
    window.addEventListener("placequota",sync);
    return () => {clearTimeout(timer); window.removeEventListener("placequota",sync);};
  },[kind]);
  return [message, useCallback(error => {
    if (error.status === 429) {
      sessionStorage.setItem(key(kind),error.message);
      window.dispatchEvent(new Event("placequota"));
    }
  },[kind])];
}
