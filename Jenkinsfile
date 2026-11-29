pipeline {
    agent any

    environment {
        NODE_ENV = 'testing'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Instalar dependencias Backend') {
            steps {
                bat '''
                    cd backend
                    npm ci
                '''
            }
        }

        stage('Backend - node:test') {
            steps {
                withCredentials([
                    string(credentialsId: 'jenkins-database-url-test', variable: 'DATABASE_URL_TEST'),
                    string(credentialsId: 'jenkins-session-secret', variable: 'SESSION_SECRET'),
                ]) {
                    bat '''
                        cd backend
                        set TEST_DB_ALLOWED_DATABASES=denuncias_jenkins_test
                        set TEST_DB_ALLOWED_USER=denuncias_jenkins_test
                        npm test
                    '''
                }
            }
        }

        stage('Frontend - Vitest') {
            steps {
                bat '''
                    cd frontend && npm ci && npm test -- --reporter=verbose
                '''
            }
        }

        stage('Ejecutar pruebas BDD Cucumber') {
            steps {
                withCredentials([
                    string(credentialsId: 'jenkins-session-secret', variable: 'SESSION_SECRET'),
                    string(credentialsId: 'jenkins-database-url-test', variable: 'DATABASE_URL_TEST'),
                ]) {
                    bat '''
                        cd backend
                        set TEST_DB_ALLOWED_DATABASES=denuncias_jenkins_test
                        set TEST_DB_ALLOWED_USER=denuncias_jenkins_test
                        npm run test:bdd
                    '''
                }
            }
        }

        stage('Archivar reportes Cucumber') {
            steps {
                archiveArtifacts artifacts: 'backend/bdd/reports/cucumber.json, backend/bdd/reports/cucumber.html', fingerprint: true
            }
        }

        stage('Publicar reporte HTML') {
            steps {
                publishHTML(target: [
                    allowMissing: false,
                    alwaysLinkToLastBuild: true,
                    keepAll: true,
                    reportDir: 'backend/bdd/reports',
                    reportFiles: 'cucumber.html',
                    reportName: 'Reporte HTML Cucumber'
                ])
            }
        }
    }

    post {
        failure {
            echo 'El pipeline fallo. Revisar la etapa indicada arriba.'
        }
        always {
            echo 'Pipeline de pruebas BDD finalizado.'
        }
    }
}
