/**
 * 简单并发队列：文件夹传输时限速派发子任务（并发上限 3）。
 * clear() 用于文件夹级取消：停止派发新任务，已运行的任务由调用方另行取消。
 */
export class ConcurrencyQueue {
  private running = 0;
  private pendingJobs: Array<() => Promise<void>> = [];

  constructor(private limit = 3) {}

  push(job: () => Promise<void>) {
    this.pendingJobs.push(job);
    this.pump();
  }

  clear() {
    this.pendingJobs.length = 0;
  }

  get pendingCount() {
    return this.pendingJobs.length;
  }

  private pump() {
    while (this.running < this.limit && this.pendingJobs.length > 0) {
      const job = this.pendingJobs.shift()!;
      this.running++;
      job()
        .catch(() => {})
        .finally(() => {
          this.running--;
          this.pump();
        });
    }
  }
}
