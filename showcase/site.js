document.querySelector("#copy-command").addEventListener("click", async () => {
  const s = document.querySelector("#copy-status");
  try {
    await navigator.clipboard.writeText(
      document.querySelector("#install-command").textContent,
    );
    s.textContent =
      "Commands copied. Run them from the downloaded project folder.";
  } catch {
    s.textContent = "Select and copy the commands above.";
  }
});
