// Заглушки экранов: каждая следующая задача заменяет свою заглушку настоящим экраном.
const stub = (title: string) => () => (
  <section>
    <h1>{title}</h1>
  </section>
)

export const Topics = stub('Темы')
export const Unit = stub('Тема')
export const Grammar = stub('Грамматика')
export const GrammarTopic = stub('Тема грамматики')
export const Reading = stub('Чтение')
export const ReadingText = stub('Текст')
export const Progress = stub('Прогресс')
export const Settings = stub('Настройки')
