import { Link } from "react-router-dom";
import "../styles/publicTravel.css";

export default function TabiWordmark() {
  return <Link className="tabi-wordmark" to="/" aria-label="타비메이트 홈"><img src="/assets/brand/tabi-wordmark.svg" width="64" height="27" alt="타비" /><small>TabiMate</small></Link>;
}
