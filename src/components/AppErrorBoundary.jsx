import { Component } from "react";

export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="entry-loading">
      <section className="entry-loading-content" role="alert">
        <h1>화면을 열 수 없어요</h1>
        <p>연결을 확인한 뒤 다시 불러와 주세요.</p>
        <button type="button" onClick={() => window.location.reload()}>다시 불러오기</button>
        <a className="recovery-home" href="/">홈으로</a>
      </section>
    </main>;
  }
}
