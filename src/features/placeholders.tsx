// Заглушки экранов: каждая следующая задача заменяет свою заглушку настоящим экраном.
const stub = (title: string) => () => (
  <section>
    <h1>{title}</h1>
  </section>
)

export const Onboarding = stub('Знакомство')
export const Home = stub('Главная')
export const Session = stub('Занятие')
export const Review = stub('Повторение')
export const Words = stub('Слова')
export const Topics = stub('Темы')
export const Unit = stub('Тема')
export const Grammar = stub('Грамматика')
export const GrammarTopic = stub('Тема грамматики')
export const Reading = stub('Чтение')
export const ReadingText = stub('Текст')
export const Progress = stub('Прогресс')
export const Settings = stub('Настройки')
export const LevelTest = stub('Контрольный тест')
