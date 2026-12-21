const notice = document.querySelector("#storage-notice");
const dismissButton = document.querySelector("#storage-notice-dismiss");
const noticeKey = "pixel-quest-storage-notice";

if (notice && dismissButton) {
  try {
    if (sessionStorage.getItem(noticeKey) !== "dismissed") notice.showModal();
  } catch (error) {
    console.warn("Could not read the storage notice preference.", error);
    notice.showModal();
  }

  dismissButton.addEventListener("click", () => {
    try {
      sessionStorage.setItem(noticeKey, "dismissed");
    } catch (error) {
      console.warn("Could not save the storage notice preference.", error);
    }
    notice.close();
  });
}
