import './globals.css';
import Shell from '../components/Shell';
export const metadata={title:{default:"Giovan’s workflows",template:"%s | Giovan’s workflows"},description:'My practical workflow reference for Python APIs, data processing, live communication, debugging and testing.'};
export default function RootLayout({children}){return <html lang="en"><body><Shell>{children}</Shell></body></html>}
