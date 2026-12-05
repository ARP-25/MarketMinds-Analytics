from django.contrib import admin
from django.urls import path
from . import views

urlpatterns = [
    path('api/chat/', views.chat_assistant, name='chat_assistant'),
    path('', views.index, name='home'),
]
