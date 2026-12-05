from django.contrib import admin
from django.urls import path
from . import views

urlpatterns = [
    path('api/chat/', views.chat_assistant, name='chat_assistant'),
    path('about/', views.about_us, name='about_us'),
    path('privacy/', views.privacy_notice, name='privacy_notice'),
    path('risk-disclaimer/', views.risk_disclaimer, name='risk_disclaimer'),
    path('terms/', views.terms_of_service, name='terms_of_service'),
    path('trading-platforms/', views.trading_platforms, name='trading_platforms'),
    path('trading-platforms/<slug:slug>/', views.trading_platform_detail, name='trading_platform_detail'),
    path('', views.index, name='home'),
]
