// Как в прототипе Figma: иконка человечка переключает главный экран и экран входа.
// Переход мгновенный (в макете «Instant»), других рабочих кнопок нет.
const userBtn = document.getElementById('userBtn');
const login = document.getElementById('login');

userBtn.addEventListener('click', () => {
  const open = login.hidden;
  login.hidden = !open;
  userBtn.setAttribute('aria-expanded', String(open));
  window.scrollTo(0, 0);
});
